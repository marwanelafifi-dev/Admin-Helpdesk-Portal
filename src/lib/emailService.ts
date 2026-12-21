import { SmtpDeliveryError, smtpResults, type SmtpResult } from "./smtpDelivery"
import { requireSlaWorkingDay } from "./requestSlaCalendar"
import nodemailer from "nodemailer"
import { renewalTestRecipient } from "./contractRenewalTest"
import type { RenewalEmployee } from "./contractRenewals"
import { signApprovalToken } from "./approvalToken"
import fs from "fs"
import path from "path"
import { mailboxList, portalMailboxes, singleMailbox } from "./emailAudience"
import { FUNCTION_EMAILS, getFunctionEmailSenderName, readEmailConfig, type EmailFunctionId } from "./emailConfig"
import { DEFAULT_ANNOUNCEMENT_SIGNATURE } from "./announcementStore"
import { functionForModule, requestDetailPathForModule, requestModuleLabel } from "./functionRegistry"
import { logServerAudit } from "./serverAuditLog"
import { REQUIRED_DOCUMENTS_LABEL, REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"

function getLogoBuffer(): Buffer | null {
  try {
    const logoPath = path.join(process.cwd(), "public", "siware-logo.png")
    return fs.readFileSync(logoPath)
  } catch {
    return null
  }
}

/**
 * SMTP transporter cache — share a single pooled connection across all calls
 * instead of opening a new connection per email.
 *
 * Why this matters: Gmail (and most SMTP servers) throttle by IP and reject
 * with `421 4.7.0 Try again later, closing connection. (EHLO)` when a single
 * client opens many connections in quick succession. A request submission
 * fires 5+ notifications back-to-back; without pooling each one tried to
 * authenticate a fresh connection and Gmail killed them all.
 *
 * `pool: true` keeps a small set of connections alive; nodemailer queues
 * sends through them, throttled by `rateLimit`. The transporter is rebuilt
 * only when the saved config changes.
 */
// One pooled connection per function (admin/hr/finance each have their own
// account), keyed by functionId — rebuilt only when that function's saved
// config actually changes.
const transporterCache = new Map<EmailFunctionId, { transporter: any; key: string }>()

function functionEmailIdentity(functionId: EmailFunctionId) {
  return {
    label: getFunctionEmailSenderName(functionId),
    email: FUNCTION_EMAILS[functionId],
  }
}

/** Shared formal shell for all request-action emails. */
function formalEmailShell(params: {
  eyebrow: string
  title: string
  reference?: string
  body: string
  footer: string
  hasLogo: boolean
}) {
  const logo = params.hasLogo
    ? `<div style="display:inline-block;background:#ffffff;border-radius:14px;padding:12px 22px;margin-bottom:18px;line-height:0;box-shadow:0 8px 18px rgba(3,20,42,0.24);"><img src="cid:siware-logo" alt="Si-Ware Systems" style="height:58px;width:auto;display:block;" /></div>`
    : `<p style="margin:0 0 16px;color:#dbeafe;font-size:13px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Si-Ware Systems</p>`

  return `<!doctype html>
<html><body style="margin:0;background:#eaf1fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#102a4c;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#edf5ff 0%,#e7eef8 55%,#f3f7fb 100%);padding:40px 16px;">
    <tr><td align="center">
      <table width="640" cellpadding="0" cellspacing="0" style="max-width:640px;background:#ffffff;border:1px solid #cfe0f2;border-radius:18px;overflow:hidden;box-shadow:0 18px 48px rgba(15,48,91,0.16);">
        <tr><td style="background:radial-gradient(circle at 88% 8%,rgba(104,216,255,0.34),transparent 32%),linear-gradient(135deg,#091f3b 0%,#123b71 62%,#185ca2 100%);padding:30px 40px 32px;text-align:center;">
          ${logo}
          <p style="margin:0 0 8px;color:#c8eaff;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">${escapeHtml(params.eyebrow)}</p>
          <h1 style="margin:0;color:#ffffff;font-size:25px;font-weight:700;line-height:1.3;">${escapeHtml(params.title)}</h1>
          ${params.reference ? `<p style="margin:8px 0 0;color:#dbeafe;font-size:13px;">${escapeHtml(params.reference)}</p>` : ""}
        </td></tr>
        <tr><td>${params.body}</td></tr>
        <tr><td style="padding:23px 40px 28px;border-top:1px solid #edf3f9;background:#fbfdff;text-align:center;"><p style="margin:0;color:#7187a3;font-size:12px;line-height:1.6;">${escapeHtml(params.footer)}</p></td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`
}

/**
 * Normalizes the legacy transactional templates that still use the original
 * compact approval header. Applied immediately before delivery so every
 * function inherits the current formal Si-Ware email treatment.
 */
function applyFormalPortalEmailStyle(html: string) {
  const formalApprovalHeader = `<div style="background:radial-gradient(circle at 88% 8%,rgba(104,216,255,0.34),transparent 32%),linear-gradient(135deg,#091f3b 0%,#123b71 62%,#185ca2 100%);color:#fff;padding:30px 28px 32px;text-align:center;"><div style="display:inline-block;background:#ffffff;border-radius:14px;padding:12px 22px;margin-bottom:18px;line-height:0;box-shadow:0 8px 18px rgba(3,20,42,0.24);"><img src="cid:siware-logo" alt="Si-Ware Systems" style="height:58px;width:auto;display:block;" /></div>`

  return html
    .replace(/<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"><\/div>/g, "")
    .replaceAll(
      `<div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">`,
      formalApprovalHeader,
    )
    .replaceAll(
      `background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif`,
      `background:#eaf1fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif`,
    )
    .replaceAll(
      `style="height:44px;width:auto;display:block;margin:0 auto 14px;"`,
      `style="height:58px;width:auto;display:block;margin:0 auto 18px;padding:10px 18px;background:#ffffff;border-radius:12px;"`,
    )
}

function money(amount: unknown, currency?: unknown) {
  const value = Number(amount)
  return Number.isFinite(value) ? `${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${typeof currency === "string" ? currency : ""}`.trim() : "—"
}

function legacyTravelRowAmount(item: Record<string, any>): { amount: number; currency: string } | null {
  // Match the request-detail legacy migration: one row has one effective
  // amount, chosen in USD → EUR → EGP priority order.
  const currency = (["USD", "EUR", "EGP"] as const).find((code) => Number(item[`${code.toLowerCase()}Amount`] ?? 0) > 0)
  if (!currency) return null
  return { amount: Number(item[`${currency.toLowerCase()}Amount`]), currency }
}

function financeLineItemsTable(headers: string[], rows: string[][], totals?: Record<string, number>) {
  if (!rows.length) return ""
  const head = headers.map((header) => `<th style="padding:8px;text-align:left;font-size:11px;color:#475569;border-bottom:1px solid #cbd5e1;">${escapeHtml(header)}</th>`).join("")
  const body = rows.map((row) => `<tr>${row.map((value) => `<td style="padding:8px;font-size:12px;color:#0f172a;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(value)}</td>`).join("")}</tr>`).join("")
  const totalsLine = Object.entries(totals ?? {}).filter(([, value]) => Number(value) > 0).map(([currency, value]) => money(value, currency)).join(" · ")
  return `<div style="padding:20px 28px 0;"><p style="margin:0 0 8px;font-size:13px;font-weight:600;color:#334155;">Submitted line items</p><table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;">${`<thead><tr style="background:#f8fafc;">${head}</tr></thead>`}<tbody>${body}</tbody></table>${totalsLine ? `<p style="margin:10px 0 0;font-size:12px;font-weight:600;color:#334155;">Totals: ${escapeHtml(totalsLine)}</p>` : ""}</div>`
}

function configKey(saved: ReturnType<typeof readEmailConfig>) {
  if (saved?.method && saved?.values) {
    return JSON.stringify(saved)
  }
  return `env|${process.env.SMTP_HOST ?? ""}|${process.env.SMTP_USER ?? ""}|${process.env.SMTP_PASSWORD ?? ""}|${process.env.SMTP_PORT ?? ""}`
}

const POOL_OPTIONS = {
  pool: true,
  // A closed connection can mean the server accepted DATA before its reply was lost.
  // Only our recipient-aware delivery code may decide to retry.
  maxRequeues: 0,
  // Gmail aggressively throttles concurrent SMTP connections from the same
  // sender. One persistent connection is the sweet spot for our volume.
  maxConnections: 1,
  maxMessages: 100,
  // Two-second window with at most one message per second keeps us well
  // under Gmail's per-connection burst limits.
  rateDelta: 2000,
  rateLimit: 1,
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  socketTimeout: 60000,
  tls: { rejectUnauthorized: true },
} as const

function createTransporter(functionId: EmailFunctionId = "admin") {
  const saved = readEmailConfig(functionId)
  if ((!saved?.method || !saved.values) && functionId !== "admin") {
    const label = functionId === "hr" ? "HR" : "Finance"
    throw new Error(`${label} email configuration is required. Configure its own account and App Password in Platform Administration → Notifications.`)
  }
  const sender = singleMailbox(emailAddressFrom(resolveFromAddress("", functionId)))
  const authenticatedMailbox = singleMailbox(saved?.values?.smtp_user || (functionId === "admin" && process.env.SMTP_USER))
  const mailboxes = portalMailboxes(functionId)
  if (!sender || mailboxes.isForeign(sender) || (authenticatedMailbox && mailboxes.isForeign(authenticatedMailbox))) {
    throw new Error("Email delivery requires a sender belonging to the selected portal.")
  }
  const key = configKey(saved)

  const cached = transporterCache.get(functionId)
  if (cached && cached.key === key) {
    return cached.transporter
  }
  if (cached) {
    // Config changed — tear down the old pool before replacing.
    try { cached.transporter.close() } catch {}
  }

  let transporter: any
  if (saved?.method && saved?.values) {
    const v = saved.values
    if (functionId !== "admin" && !singleMailbox(v.smtp_user)) {
      throw new Error("Configure the sending address for this portal.")
    }
    if (["gmail_app_password", "smtp_relay"].includes(saved.method) && (!singleMailbox(v.smtp_user) || !v.smtp_password)) {
      throw new Error("Configure the sender email and password for this portal.")
    }
    if (saved.method === "gmail_app_password") {
      transporter = nodemailer.createTransport({
        host: "smtp.gmail.com", port: 465, secure: true,
        auth: { user: v.smtp_user, pass: v.smtp_password },
        ...POOL_OPTIONS,
      })
    } else if (saved.method === "smtp_relay") {
      transporter = nodemailer.createTransport({
        host: "smtp-relay.gmail.com", port: 587, secure: false,
        auth: { user: v.smtp_user, pass: v.smtp_password },
        ...POOL_OPTIONS,
      })
    } else if (saved.method === "gmail_oauth2") {
      if (!v.oauth2_client_id || !v.oauth2_client_secret || !v.oauth2_refresh_token) throw new Error("Incomplete Gmail OAuth2 credentials.")
      transporter = nodemailer.createTransport({
        host: "smtp.gmail.com", port: 465, secure: true, ...POOL_OPTIONS,
        auth: { type: "OAuth2", user: v.smtp_user, clientId: v.oauth2_client_id, clientSecret: v.oauth2_client_secret, refreshToken: v.oauth2_refresh_token },
      })
    } else if (saved.method === "ses") {
      if (!v.aws_access_key || !v.aws_secret_key) throw new Error("Incomplete Amazon SES SMTP credentials.")
      transporter = nodemailer.createTransport({
        host: `email-smtp.${v.aws_region || "us-east-1"}.amazonaws.com`, port: 587, secure: false, ...POOL_OPTIONS,
        auth: { user: v.aws_access_key, pass: v.aws_secret_key },
      })
    } else {
      throw new Error("This sending method is no longer supported. Select a supported method and save this portal account.")
    }
  } else {
    const port = parseInt(process.env.SMTP_PORT || "587")
    const secure = process.env.SMTP_SECURE === "true" || port === 465
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "mail.si-ware.com",
      port, secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      ...POOL_OPTIONS,
    })
  }

  transporterCache.set(functionId, { transporter, key })
  return transporter
}

/**
 * Resolve the From address every email send should use, for a given
 * function's account (admin/hr/finance — see src/lib/functionRegistry.ts
 * for which module belongs to which function).
 *
 * Order of precedence:
 *   1. `SMTP_FROM` env var — explicit override, but only for the "admin"
 *      function (the original single-account setup); hr/finance never had
 *      an env var so they always defer to their saved GUI config.
 *   2. That function's saved account (Admin → Notifications, per-function
 *      tab) — smtp_from_name + smtp_user.
 *   3. `SMTP_USER` env var wrapped with the default display name (admin
 *      function only).
 *   4. Hardcoded fallback (`adminhelpdesk@si-ware.com`) so we never send a
 *      `From: <undefined>` line — that's a hard 553 rejection from Gmail.
 */
function emailAddressFrom(value: string): string {
  return value.match(/<([^>]+)>/)?.[1]?.trim() || value.trim()
}

function resolveFromAddress(_defaultDisplayName = "", functionId: EmailFunctionId = "admin"): string {
  const senderName = getFunctionEmailSenderName(functionId)
  if (functionId === "admin" && process.env.SMTP_FROM && process.env.SMTP_FROM.trim()) {
    return `"${senderName}" <${emailAddressFrom(process.env.SMTP_FROM)}>`
  }
  const saved = readEmailConfig(functionId)
  if (saved?.values?.smtp_user) {
    return `"${senderName}" <${saved.values.smtp_user}>`
  }
  if (functionId === "admin" && process.env.SMTP_USER && process.env.SMTP_USER.trim()) {
    return `"${senderName}" <${process.env.SMTP_USER}>`
  }
  // Last-resort fallback so we never produce `From: <undefined>`.
  const fallbackEmail = functionId === "hr"
    ? "human.resources@si-ware.com"
    : functionId === "finance"
      ? "ap@si-ware.com"
      : "adminhelpdesk@si-ware.com"
  return `"${senderName}" <${fallbackEmail}>`
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

function getBaseUrl() {
  return process.env.NEXTAUTH_URL || process.env.AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3003"
}

function getMailDomain() {
  const fromEmail = process.env.SMTP_USER || "adminhelpdesk@si-ware.com"
  return fromEmail.split("@")[1] || "si-ware.com"
}

function getRequestThreadHeaders(requestId: string) {
  const normalizedRequestId = requestId.toLowerCase().replace(/[^a-z0-9-]/g, "-")
  const domain = getMailDomain()
  const rootMessageId = `<admin-helpdesk-request-${normalizedRequestId}@${domain}>`
  const messageId = `<admin-helpdesk-request-${normalizedRequestId}-${Date.now()}@${domain}>`

  return {
    messageId,
    inReplyTo: rootMessageId,
    references: rootMessageId,
  }
}

function getReplyToAddress(requestId: string, functionId: EmailFunctionId = "admin") {
  const replyToBase =
    (functionId !== "admin" ? FUNCTION_EMAILS[functionId] : undefined) ||
    process.env.EMAIL_REPLY_TO ||
    process.env.SMTP_REPLY_TO ||
    process.env.SMTP_USER ||
    "adminhelpdesk@si-ware.com"

  const configured = singleMailbox(replyToBase)
  const mailbox = configured && !portalMailboxes(functionId).isForeign(configured) ? configured : FUNCTION_EMAILS[functionId]
  const [localPart, domain] = mailbox.split("@")
  const normalizedRequestId = requestId.toLowerCase().replace(/[^a-z0-9-]/g, "-")
  return `${localPart}+request-${normalizedRequestId}@${domain}`
}

export function getRequestEmailSubject(requestTitle: string, requestId: string) {
  return `${requestTitle} - ${requestId}`
}

function recipientFields(value: unknown): unknown[] {
  if (value == null) return []
  return Array.isArray(value) ? value : [value]
}

async function sendMailWithRetry(transporter: any, mailOptions: any, maxRetries = 3, beforeAttempt?: () => void) {
  // Each caller supplies individual mailboxes. Reject malformed legacy records
  // before SMTP can interpret a single field as a list or group of recipients.
  const primary = recipientFields(mailOptions.to)
  const copies = recipientFields(mailOptions.cc)
  if (!(primary.length || copies.length) || [...primary, ...copies].some(address => !singleMailbox(address))) {
    throw new Error("Email delivery requires a valid mailbox for each recipient")
  }
  const to = mailboxList(primary)
  const cc = mailboxList(copies).filter(address => !to.includes(address))
  mailOptions = { ...mailOptions, to, cc: cc.length ? cc : undefined }
  if (typeof mailOptions?.html === "string") {
    mailOptions = { ...mailOptions, html: applyFormalPortalEmailStyle(mailOptions.html) }
  }
  const from = String(mailOptions.from ?? "")
  const senderFunction = getEmailFunctionForAudit(from)
  const requestId = String(mailOptions.headers?.["X-ARP-Request-ID"] ?? "")
  const auditTitle = String(mailOptions.headers?.["X-ARP-Audit-Title"] ?? requestId) || "System email"
  const auditContext = String(mailOptions.headers?.["X-ARP-Audit-Context"] ?? "")
  const recipientList = (value: unknown) => Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value ?? "")
  const deliveryDetails = `Function: ${senderFunction}; From: ${from}; To: ${recipientList(mailOptions.to)}; CC: ${recipientList(mailOptions.cc) || "None"}; Subject: ${String(mailOptions.subject ?? "")}${auditContext ? `; ${auditContext}` : ""}`
  let remaining = [...to, ...cc]
  const outcomes = new Map<string, SmtpResult>()
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    beforeAttempt?.()
    let results: SmtpResult[]
    try {
      const reply = await transporter.sendMail({ ...mailOptions,
        to: to.filter(email => remaining.includes(email)), cc: cc.filter(email => remaining.includes(email)) })
      results = smtpResults(remaining, reply)
    } catch (error) {
      results = smtpResults(remaining, undefined, error as Parameters<typeof smtpResults>[2])
    }
    for (const result of results) outcomes.set(result.email, result)
    remaining = results.filter(result => result.status === "temporary").map(result => result.email)
    if (!remaining.length || attempt === maxRetries) break
    const throttled = results.some(result => result.detail === "SMTP 421")
    await new Promise(resolve => setTimeout(resolve, throttled ? 6000 * attempt : 2 ** attempt * 1000))
  }
  const results = [...outcomes.values()]
  const success = results.every(result => result.status === "accepted")
  const report = new SmtpDeliveryError(results)
  logServerAudit({
    actor: "System", actorEmail: "", action: success ? "email_sent" : "email_failed", targetId: requestId,
    targetTitle: auditTitle, details: "SMTP accepted " + results.filter(r => r.status === "accepted").length +
      "/" + results.length + ". " + report.message + "; " + deliveryDetails,
    category: "email", outcome: success ? "success" : "failure", functionName: senderFunction,
  })
  if (!success) throw report
}

function getEmailFunctionForAudit(from: string): "Administration" | "People" | "Finance" {
  const normalized = from.toLowerCase()
  const hrEmail = readEmailConfig("hr")?.values?.smtp_user?.toLowerCase()
  const financeEmail = readEmailConfig("finance")?.values?.smtp_user?.toLowerCase()
  if ((hrEmail && normalized.includes(hrEmail)) || /people team|\bhr@|human\.resources@/.test(normalized)) return "People"
  if ((financeEmail && normalized.includes(financeEmail)) || /finance team|\bap@/.test(normalized)) return "Finance"
  return "Administration"
}

export async function sendPortalTestEmail(functionId: EmailFunctionId, recipient: string) {
  const transporter = createTransporter(functionId)
  const name = getFunctionEmailSenderName(functionId)
  await sendMailWithRetry(transporter, {
    from: resolveFromAddress(name, functionId),
    to: recipient,
    subject: name + " email configuration test",
    text: "This test was sent using the saved " + name + " notification settings.",
    headers: { "X-ARP-Audit-Title": "Portal email configuration test" },
  })
}

export async function sendWelcomeEmail(params: {
  to: string
  name: string
  password: string
  loginUrl: string
  mustChangePassword?: boolean
}) {
  const transporter = createTransporter()
  const logoBuffer = getLogoBuffer()

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; background: #f4f6f8; margin: 0; padding: 0; }
    .container { max-width: 640px; margin: 40px auto; background: #ffffff; border: 1px solid #cfe0f2; border-radius: 18px; overflow: hidden; box-shadow: 0 18px 48px rgba(15,48,91,0.16); }
    .header { background: radial-gradient(circle at 88% 8%,rgba(104,216,255,0.34),transparent 32%), linear-gradient(135deg,#091f3b 0%,#123b71 62%,#185ca2 100%); padding: 32px 40px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.3px; }
    .header p { color: #94a3b8; margin: 6px 0 0; font-size: 13px; }
    .body { padding: 36px 40px; }
    .body p { color: #374151; font-size: 14px; line-height: 1.7; margin: 0 0 16px; }
    .credentials { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px 24px; margin: 24px 0; }
    .credentials table { width: 100%; border-collapse: collapse; }
    .credentials td { padding: 8px 0; font-size: 14px; color: #374151; }
    .credentials td:first-child { font-weight: 600; color: #64748b; width: 100px; }
    .credentials td:last-child { font-family: monospace; font-size: 14px; color: #0f172a; }
    .btn { display: inline-block; background: #2563eb; color: #ffffff !important; text-decoration: none; padding: 12px 28px; border-radius: 6px; font-size: 14px; font-weight: 600; margin: 8px 0 24px; }
    .warning { background: #fefce8; border: 1px solid #fde047; border-radius: 6px; padding: 12px 16px; font-size: 13px; color: #854d0e; }
    .footer { background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px 40px; text-align: center; }
    .footer p { color: #94a3b8; font-size: 12px; margin: 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      ${logoBuffer ? `<div style="display:inline-block;background:#ffffff;border-radius:14px;padding:12px 22px;margin:0 auto 18px;line-height:0;"><img src="cid:siware-logo" alt="Si-Ware Systems" style="height:58px;width:auto;display:block;" /></div>` : ""}
      <h1>Welcome to the Si-Ware Portal</h1>
      <p>Account access details</p>
    </div>
    <div class="body">
      <p>Hello <strong>${params.name}</strong>,</p>
      <p>Your account on the <strong>Si-Ware Systems Admin Helpdesk Portal</strong> has been created. You can now log in using the credentials below.</p>

      <div class="credentials">
        <table>
          <tr>
            <td>Portal URL</td>
            <td><a href="${params.loginUrl}" style="color:#2563eb;">${params.loginUrl}</a></td>
          </tr>
          <tr>
            <td>Email</td>
            <td>${params.to}</td>
          </tr>
          <tr>
            <td>Password</td>
            <td>${params.password}</td>
          </tr>
        </table>
      </div>

      <a href="${params.loginUrl}" class="btn">Sign in to Portal</a>

      <div class="warning">
        ${params.mustChangePassword === false
          ? "Keep this password confidential and do not share it with anyone."
          : "This is a temporary password for your first login only. You will be required to create a new password immediately after signing in. Do not share this temporary password with anyone."}
      </div>
    </div>
    <div class="footer">
      <p>This is an automated message from Si-Ware Systems IT Team &nbsp;·&nbsp; adminhelpdesk@si-ware.com</p>
      <p style="margin-top:4px;">If you did not expect this email, please contact the IT Helpdesk immediately.</p>
    </div>
  </div>
</body>
</html>
`

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware IT Helpdesk"),
    to: params.to,
    subject: "Si-Ware Systems Admin Portal — Your Account Credentials",
    html,
    ...(logoBuffer ? {
      attachments: [{ filename: "siware-logo.png", content: logoBuffer, cid: "siware-logo", contentType: "image/png" }],
    } : {}),
  })
}

export async function sendRequestUpdateEmail(params: {
  to: string[]
  cc?: string[]
  updateType: "status" | "comment" | "request_updated" | "assignment" | "required_documents"
  decisionSummary?: string
  onOutcomeAttempt?: () => void
  requestId: string
  requestTitle: string
  module: string
  actorName?: string
  preview?: string
  previousStatus?: string
  newStatus?: string
  commentAttachments?: Array<{
    filename: string
    content: Buffer
    contentType?: string
    portalUrl?: string
  }>
}) {
  const recipients = Array.from(new Set(params.to.filter(Boolean)))
  if (!recipients.length && !params.cc?.some(Boolean)) return

  const emailFn = functionForModule(params.module)
  const functionIdentity = functionEmailIdentity(emailFn)
  const transporter = createTransporter(emailFn)
  const isRequiredDocuments = params.updateType === "required_documents"
  const actionUrl = `${getBaseUrl()}${requestDetailPathForModule(params.module, params.requestId)}${isRequiredDocuments ? "?tab=comments" : ""}`
  const actor = params.actorName || "A team member"
  const moduleLabel = requestModuleLabel(params.module)
  const threadHeaders = getRequestThreadHeaders(params.requestId)
  const replyTo = getReplyToAddress(params.requestId, emailFn)

  const subject = (isRequiredDocuments ? "[Action required] " : "") + getRequestEmailSubject(params.requestTitle, params.requestId)

  const isNewRequest = params.updateType === "request_updated"

  const headline =
    isRequiredDocuments ? `Action required: ${REQUIRED_DOCUMENTS_LABEL}` :
    params.updateType === "status"
      ? "Request status updated"
      : params.updateType === "comment"
      ? "New comment added"
      : params.updateType === "assignment" ? "Request assigned" : "New request added"

  const bodyLine =
    isRequiredDocuments
      ? "Finance needs additional documents to continue processing your request."
      : isNewRequest
      ? `<strong>${escapeHtml(actor)}</strong> submitted a new request to the ${escapeHtml(functionIdentity.label)}.`
      : `<strong>${escapeHtml(actor)}</strong> updated a request managed by the ${escapeHtml(functionIdentity.label)}.`

  const detail =
    params.updateType === "status"
      ? `Status changed${params.previousStatus ? ` from ${params.previousStatus === REQUIRED_DOCUMENTS_STATUS ? REQUIRED_DOCUMENTS_LABEL : params.previousStatus}` : ""}${params.newStatus ? ` to ${params.newStatus === REQUIRED_DOCUMENTS_STATUS ? REQUIRED_DOCUMENTS_LABEL : params.newStatus}` : ""}.`
      : params.preview || "A new update was added to the request."

  const commentAttachmentNote = params.updateType === "comment" && params.commentAttachments?.length
    ? `<div style="margin-top:14px;padding:13px 15px;background:#eef6ff;border:1px solid #cfe2f7;border-radius:8px;color:#185ea9;font-size:13px;"><strong>${params.commentAttachments.length} file${params.commentAttachments.length === 1 ? "" : "s"} attached</strong> to this comment.<div style="margin-top:8px;line-height:1.7;">${params.commentAttachments.map((item) => item.portalUrl ? `<a href="${escapeHtml(item.portalUrl)}" style="color:#185ea9;font-weight:700;text-decoration:none;">Open ${escapeHtml(item.filename)} in the portal &rarr;</a>` : escapeHtml(item.filename)).join("<br>")}</div></div>`
    : ""

  const logoBuffer = getLogoBuffer()
  const logoHtml = logoBuffer
    ? `<img src="cid:siware-logo" alt="Si-Ware Systems" style="height:44px;width:auto;display:block;margin:0 auto 14px;" />`
    : `<p style="margin:0 0 8px;color:#94a3b8;font-size:13px;letter-spacing:1px;text-transform:uppercase;">Si-Ware Systems</p>`

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; background: #eaf1fa; margin: 0; padding: 0; }
    .container { max-width: 640px; margin: 40px auto; background: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #cfe0f2; box-shadow: 0 18px 48px rgba(15,48,91,0.16); }
    .header { background: radial-gradient(circle at 88% 8%,rgba(104,216,255,0.34),transparent 32%), linear-gradient(135deg,#091f3b 0%,#123b71 62%,#185ca2 100%); padding: 30px 40px 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; }
    .body { padding: 30px 40px; color: #334155; font-size: 14px; line-height: 1.7; }
    .meta { background: #f7fbff; border: 1px solid #d7e8fa; border-left: 4px solid #2563eb; border-radius: 10px; padding: 16px 18px; margin: 22px 0; }
    .meta div { margin: 6px 0; }
    .label { color: #64748b; font-weight: 600; display: inline-block; min-width: 96px; }
    .btn { display: inline-block; background: #2563eb; color: #ffffff !important; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 700; }
    .footer { background: #fbfdff; border-top: 1px solid #edf3f9; padding: 20px 40px; color: #7187a3; font-size: 12px; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      ${logoHtml}
      <h1>${escapeHtml(headline)}</h1>
    </div>
    <div class="body">
      <p>${bodyLine}</p>
      <div class="meta">
        <div><span class="label">Request</span>${escapeHtml(params.requestTitle)}</div>
        <div><span class="label">Request ID</span>${escapeHtml(params.requestId)}</div>
        <div><span class="label">Module</span>${escapeHtml(moduleLabel)}</div>
        <div><span class="label">Update</span>${escapeHtml(detail)}</div>
        ${params.decisionSummary ? `<div><span class="label">Decision</span>${escapeHtml(params.decisionSummary)}</div>` : ""}
      </div>
      ${commentAttachmentNote}
      <a href="${actionUrl}" class="btn">${isRequiredDocuments ? "Open request comments" : "Open request"}</a>
    </div>
    <div class="footer">This is an automated notification from Si-Ware Systems ${escapeHtml(functionIdentity.label)} &nbsp;·&nbsp; ${escapeHtml(functionIdentity.email)}</div>
  </div>
</body>
</html>
`

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress(`Si-Ware ${functionIdentity.label}`, emailFn),
    to: recipients,
    cc: params.cc?.filter(Boolean),
    replyTo,
    subject,
    messageId: threadHeaders.messageId,
    inReplyTo: threadHeaders.inReplyTo,
    references: threadHeaders.references,
    headers: {
      "X-ARP-Request-ID": params.requestId,
      "X-ARP-Update-Type": params.updateType,
    },
    html,
    attachments: [
      ...(logoBuffer ? [{
        filename: "siware-logo.png",
        content: logoBuffer,
        cid: "siware-logo",
        contentType: "image/png",
      }] : []),
      ...(params.updateType === "comment" ? (params.commentAttachments ?? []) : []),
    ],
  }, params.onOutcomeAttempt ? 1 : 3, params.onOutcomeAttempt)
}

interface RequestSlaReminderEmail {
  requestId: string
  requestTitle: string
  module: string
  requesterName: string
  requesterEmail?: string
  status: string
  slaBasis: "submission" | "approval"
  reminderWorkingDay: number
  slaWorkingDays: number
  deadline: string
}

export function sendFinanceSlaReminderEmail(params: RequestSlaReminderEmail) {
  return sendRequestSlaReminderEmail("finance", params)
}

export async function sendRequestSlaReminderEmail(portal: "finance" | "hr", params: RequestSlaReminderEmail, recipients = [FUNCTION_EMAILS[portal]], guard?: () => void) {
  if (functionForModule(params.module) !== portal) throw new Error("SLA sender must own the request module")
  const team = portal === "finance" ? "Finance Team" : "People Team"
  const label = portal === "finance" ? "Finance" : "People Team"
  const transporter = createTransporter(portal)
  const logoBuffer = getLogoBuffer()
  const actionUrl = `${getBaseUrl()}${requestDetailPathForModule(params.module, params.requestId)}`
  const moduleLabel = requestModuleLabel(params.module)
  const basisLabel = params.slaBasis === "approval" ? "after approval" : "after submission"
  const statusLabel = params.status.replace(/_/g, " ")
  const value = (input: string) => escapeHtml(input || "—")
  const body = `
    <div style="padding:30px 40px;color:#334155;font-size:14px;line-height:1.65;">
      <p style="margin:0 0 16px;">Dear ${team},</p>
      <p style="margin:0;">This request has reached its ${label} SLA reminder point and requires review.</p>
      <div style="margin:22px 0;background:#fff8e7;border:1px solid #f5c451;border-left:4px solid #f59e0b;border-radius:10px;padding:16px 18px;">
        <table role="presentation" style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:5px 0;width:120px;color:#64748b;font-weight:700;">Request</td><td style="padding:5px 0;color:#102a4c;font-weight:700;">${value(params.requestTitle)}</td></tr>
          <tr><td style="padding:5px 0;color:#64748b;font-weight:700;">Request ID</td><td style="padding:5px 0;color:#102a4c;">${value(params.requestId)}</td></tr>
          <tr><td style="padding:5px 0;color:#64748b;font-weight:700;">Module</td><td style="padding:5px 0;color:#102a4c;">${value(moduleLabel)}</td></tr>
          <tr><td style="padding:5px 0;color:#64748b;font-weight:700;">Requester</td><td style="padding:5px 0;color:#102a4c;">${value(params.requesterName)}${params.requesterEmail ? ` (${value(params.requesterEmail)})` : ""}</td></tr>
          <tr><td style="padding:5px 0;color:#64748b;font-weight:700;">Current status</td><td style="padding:5px 0;color:#102a4c;">${value(statusLabel)}</td></tr>
          <tr><td style="padding:5px 0;color:#64748b;font-weight:700;">SLA timing</td><td style="padding:5px 0;color:#102a4c;">Working day ${params.reminderWorkingDay} ${value(basisLabel)} of ${params.slaWorkingDays}</td></tr>
          <tr><td style="padding:5px 0;color:#9a3412;font-weight:700;">SLA deadline</td><td style="padding:5px 0;color:#9a3412;font-weight:800;">${value(params.deadline)}</td></tr>
        </table>
      </div>
      <a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;">Open request in portal &rarr;</a>
    </div>`

  const html = formalEmailShell({
    eyebrow: `Si-Ware ${team}`,
    title: "SLA reminder requires attention",
    reference: `${params.requestId} · deadline ${params.deadline}`,
    body,
    footer: `This is an automated ${label} SLA reminder from the Si-Ware Company Portal.`,
    hasLogo: Boolean(logoBuffer),
  })

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress(`Si-Ware ${team}`, portal),
    to: recipients,
    subject: `[Action required] ${label} SLA reminder — ${params.requestId}`,
    html,
    headers: {
      "X-ARP-Request-ID": params.requestId,
      "X-ARP-Notification-Type": `${portal}_sla_reminder`,
      "X-ARP-Audit-Title": `${label} SLA reminder email`,
      "X-ARP-Audit-Context": `${label} SLA reminder; deadline ${params.deadline}`,
    },
    attachments: logoBuffer ? [{
      filename: "siware-logo.png", content: logoBuffer, cid: "siware-logo", contentType: "image/png",
    }] : [],
  }, 3, () => {
    requireSlaWorkingDay()
    guard?.()
  })
}

/** Operational reminder for Administration-owned work. This is internal only:
 * requesters do not receive an SLA note or a reminder email. */
export async function sendAdminSlaReminderEmail(params: {
  requestId: string
  requestTitle: string
  module: string
  requesterName: string
  status: string
  slaBasis: "submission" | "approval"
  reminderDay: number
}) {
  const transporter = createTransporter("admin")
  const actionUrl = `${getBaseUrl()}${requestDetailPathForModule(params.module, params.requestId)}`
  const basis = params.slaBasis === "approval" ? "after approval" : "after submission"
  const html = formalEmailShell({
    eyebrow: "Si-Ware Administration Team",
    title: "SLA reminder requires attention",
    reference: params.requestId,
    footer: "This is an internal Administration SLA reminder from the Si-Ware Company Portal.",
    hasLogo: Boolean(getLogoBuffer()),
    body: `<div style="padding:30px 40px;color:#334155;font-size:14px;line-height:1.65;"><p style="margin:0 0 16px;">Dear Administration Team,</p><p style="margin:0;">This request remains open ${params.reminderDay} working days ${basis}. Friday and Saturday are excluded.</p><div style="margin:22px 0;background:#fff8e7;border:1px solid #f5c451;border-left:4px solid #f59e0b;border-radius:10px;padding:16px 18px;"><p style="margin:0 0 8px;"><strong>Request:</strong> ${escapeHtml(params.requestTitle)}</p><p style="margin:0 0 8px;"><strong>Requester:</strong> ${escapeHtml(params.requesterName)}</p><p style="margin:0;"><strong>Current status:</strong> ${escapeHtml(params.status.replaceAll("_", " "))}</p></div><a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;">Open request in portal &rarr;</a></div>`,
  })
  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Administration Team", "admin"), to: "adminhelpdesk@si-ware.com",
    subject: `[Action required] Administration SLA reminder — ${params.requestId}`, html,
    headers: { "X-ARP-Request-ID": params.requestId, "X-ARP-Notification-Type": "admin_sla_reminder", "X-ARP-Audit-Title": "Administration SLA reminder email" },
  }, 3, requireSlaWorkingDay)
}

export async function sendAnnouncementEmail(params: {
  to: string[]
  cc?: string[]
  subject: string
  body: string
  signature?: string
  senderName?: string
  functionId?: EmailFunctionId
  attachments?: Array<{
    filename: string
    content: Buffer
    contentType?: string
  }>
}) {
  const recipients = Array.from(new Set(params.to.filter(Boolean)))
  if (recipients.length === 0) return

  const announcementFunction = params.functionId ?? "admin"
  const functionIdentity = functionEmailIdentity(announcementFunction)
  const transporter = createTransporter(announcementFunction)
  const logoBuffer = getLogoBuffer()
  const bodyHtml = params.body
    .split(/\r?\n/)
    .map((line) => line.trim()
      ? `<p style="margin:0 0 14px;color:#1f2937;font-size:15px;line-height:1.7;">${escapeHtml(line)}</p>`
      : `<div style="height:10px;"></div>`)
    .join("")
  const signatureLines = (params.signature?.trim() || DEFAULT_ANNOUNCEMENT_SIGNATURE).split(/\r?\n/)
  const signatureName = signatureLines[0]?.trim() || ""
  const signatureTitle = signatureLines[1]?.trim() || ""
  const signaturePhone = signatureLines[2]?.trim() || ""
  const hasSignatureBlock = Boolean(signatureName || signatureTitle || signaturePhone)
  const disclaimerLines = hasSignatureBlock ? signatureLines.slice(3) : signatureLines
  const disclaimer = disclaimerLines.filter((line) => line.trim()).join(" ")

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,'Segoe UI','Helvetica Neue',Arial,sans-serif;color:#1f2937;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.1);border-radius:8px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background:linear-gradient(135deg,#1a2332 0%,#0f1622 100%);padding:48px 40px;text-align:center;">
              ${logoBuffer ? `<div style="display:inline-block;background:#ffffff;border-radius:14px;padding:12px 22px;margin:0 auto 20px;line-height:0;box-shadow:0 8px 18px rgba(3,20,42,0.24);"><img src="cid:siware-logo" alt="Si-Ware Systems" style="height:58px;width:auto;display:block;" /></div>` : `<div style="margin:0 auto 20px;text-align:center;"><h2 style="margin:0;color:#ffffff;font-size:14px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">SI-WARE SYSTEMS</h2></div>`}
              <h1 style="margin:0;color:#ffffff;font-size:28px;font-weight:700;line-height:1.35;word-break:break-word;max-width:520px;margin-left:auto;margin-right:auto;letter-spacing:-0.5px;">${escapeHtml(params.subject)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 40px;color:#374151;font-size:15px;line-height:1.7;">
              ${bodyHtml}
            </td>
          </tr>
          ${hasSignatureBlock ? `
          <tr>
            <td style="padding:32px 40px;border-top:none;">
              <table cellpadding="0" cellspacing="0" width="100%" style="margin:0;">
                <tr>
                  <td style="vertical-align:middle;text-align:left;">
                    <p style="margin:0;color:#1f2937;font-size:14px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;">${escapeHtml(signatureName)}</p>
                    ${signatureTitle ? `<p style="margin:6px 0 0;color:#4b5563;font-size:12px;font-weight:500;letter-spacing:0.2px;">${escapeHtml(signatureTitle)}</p>` : ""}
                    ${signaturePhone ? `<p style="margin:8px 0 0;color:#6b7280;font-size:12px;letter-spacing:0.1px;font-weight:500;">${escapeHtml(signaturePhone)}</p>` : ""}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ""}
          <tr>
            <td style="padding:24px 40px;background:#f9fafb;border-top:1px solid #e5e7eb;">
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:0;">
                <tr>
                  <td style="padding:8px 0;">
                    <p style="margin:0;color:#6b7280;font-size:11px;line-height:1.65;border-left:3px solid #1e5ba8;padding-left:12px;padding-right:0;">
                      ${escapeHtml(disclaimer || "This message and any attachments are confidential and may be privileged or otherwise protected from disclosure. If you are not the intended recipient, please telephone or mail the sender and delete this message and any attachment from your system.")}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
        <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;margin-top:24px;">
          <tr>
            <td style="text-align:center;padding:0 20px;">
              <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.6;">© 2026 Si-Ware Systems. All rights reserved. | This is an automated notification from the ${escapeHtml(functionIdentity.label)}.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  // Send individual emails to each recipient to create separate threads
  // instead of grouping all recipients in one "To:" line
  // Use unique Message-ID and break threading headers to prevent Gmail from grouping
  // Add delay between sends to avoid Gmail SMTP throttling (421 errors)
  for (let i = 0; i < recipients.length; i++) {
    const recipient = recipients[i]
    const uniqueMessageId = `<announcement-${Date.now()}-${i}-${Math.random().toString(36).substr(2, 9)}@si-ware.com>`
    const uniqueTimestamp = `${Date.now()}-${i}`

    // Add 500ms delay between each email to respect Gmail rate limits
    if (i > 0) {
      await new Promise(resolve => setTimeout(resolve, 500))
    }

    await sendMailWithRetry(transporter, {
      from: resolveFromAddress(`Si-Ware ${functionIdentity.label}`, announcementFunction),
      to: recipient,
      cc: params.cc?.filter(Boolean),
      subject: params.subject,
      html,
      messageId: uniqueMessageId,
      headers: {
        "X-Priority": "3",
        "X-MSMail-Priority": "Normal",
        // Prevent Gmail from threading these emails together
        "References": uniqueMessageId,
        "In-Reply-To": uniqueMessageId,
        // Custom header to mark as bulk/announcement (not a reply)
        "X-Mailer": `Si-Ware ${functionIdentity.label} Portal`,
        "X-Originating-IP": "[127.0.0.1]",
        // Prevent automatic conversation grouping
        "Precedence": "bulk",
        "List-ID": `announcements-${uniqueTimestamp}@si-ware.com`,
      },
      attachments: [
        ...(logoBuffer ? [{
          filename: "siware-logo.png",
          content: logoBuffer,
          cid: "siware-logo",
          contentType: "image/png",
        }] : []),
        ...(params.attachments ?? []),
      ],
    })
  }
}

function resolveTemplateVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`)
}

export async function sendFeedbackSurveyEmail(params: {
  surveyId: string
  requesterName: string
  requesterEmail: string
  requestId: string
  requestTitle: string
  module: string
  customSubject?: string
  customBody?: string
}) {
  const emailFn = functionForModule(params.module)
  const functionLabel = emailFn === "finance" ? "Finance Team" : emailFn === "hr" ? "People Team" : "Administration Team"
  const transporter = createTransporter(emailFn)
  const baseUrl = getBaseUrl()
  const surveyUrl = `${baseUrl}/feedback-survey?id=${params.surveyId}`
  const moduleLabel = requestModuleLabel(params.module)

  const templateVars = {
    requesterName: params.requesterName,
    requestTitle: params.requestTitle,
    requestId: params.requestId,
    module: moduleLabel,
  }

  const subject = params.customSubject
    ? resolveTemplateVars(params.customSubject, templateVars)
    : `How was your ${moduleLabel} request? — ${params.requestTitle}`

  const greetingParagraph = params.customBody
    ? resolveTemplateVars(params.customBody, templateVars)
      .split("\n")
      .map((line) => line.trim() ? `<p style="margin:10px 0 0;font-size:15px;color:#374151;line-height:1.6;">${escapeHtml(line)}</p>` : "")
      .join("")
    : `<p style="margin:0;font-size:15px;color:#374151;">Hi <strong>${escapeHtml(params.requesterName)}</strong>,</p>
          <p style="margin:10px 0 0;font-size:15px;color:#374151;line-height:1.6;">
            Your <strong>${moduleLabel}</strong> request has been completed. We'd appreciate your feedback to help us improve our services.
          </p>`

  const stars = (filled: number) =>
    [1,2,3,4,5].map((s) =>
      s <= filled
        ? `<span style="color:#f59e0b;font-size:28px;">&#9733;</span>`
        : `<span style="color:#d1d5db;font-size:28px;">&#9733;</span>`
    ).join("")

  const ratingRows = [
    { label: "Excellent", stars: 5, color: "#059669" },
    { label: "Very Good", stars: 4, color: "#2563eb" },
    { label: "Good",      stars: 3, color: "#7c3aed" },
    { label: "Fair",      stars: 2, color: "#d97706" },
    { label: "Poor",      stars: 1, color: "#dc2626" },
  ]

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#eaf1fa;font-family:Arial,Helvetica,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#edf5ff 0%,#e7eef8 55%,#f3f7fb 100%);padding:40px 16px;">
  <tr><td align="center">
    <table width="640" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #dbe7f4;border-radius:18px;overflow:hidden;box-shadow:0 18px 48px rgba(15,48,91,0.16);">

      <!-- Header -->
      <tr>
        <td style="background:radial-gradient(circle at 88% 8%,rgba(104,216,255,0.34),transparent 32%),linear-gradient(135deg,#091f3b 0%,#123b71 62%,#185ca2 100%);padding:34px 40px 34px;text-align:center;">
          <div style="display:inline-block;background:#ffffff;border-radius:14px;padding:12px 22px;margin-bottom:20px;line-height:0;box-shadow:0 8px 18px rgba(3,20,42,0.24);"><img src="cid:siware-logo" alt="Si-Ware Systems" style="height:58px;width:auto;display:block;" /></div>
          <p style="margin:0 0 9px;color:#c8eaff;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;">Si-Ware Portal &bull; ${escapeHtml(functionLabel)}</p>
          <h1 style="margin:0;color:#ffffff;font-size:26px;font-weight:700;letter-spacing:-0.2px;">Your request is complete</h1>
          <p style="margin:9px 0 0;color:#dbeafe;font-size:14px;line-height:1.5;">Help us improve the way we serve you.</p>
        </td>
      </tr>

      <!-- Request Info -->
      <tr>
        <td style="padding:30px 40px 0;">
          <p style="margin:0 0 8px;color:#52739b;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;">Completed request</p>
          <div style="background:linear-gradient(135deg,#f6faff,#eef6ff);border:1px solid #cfe2f7;border-left:4px solid #2563eb;border-radius:10px;padding:16px 18px;">
            <p style="margin:0;font-size:16px;font-weight:700;color:#102a4c;">${escapeHtml(params.requestTitle)}</p>
            <p style="margin:5px 0 0;font-size:13px;color:#52739b;">${params.requestId} &bull; ${moduleLabel}</p>
          </div>
        </td>
      </tr>

      <!-- Greeting -->
      <tr>
        <td style="padding:24px 40px 0;">
          <div style="background:#f7fbff;border:1px solid #d7e8fa;border-radius:12px;padding:18px 20px;">
            <p style="margin:0 0 10px;color:#1d5fba;font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">A quick note from Si-Ware</p>
            ${greetingParagraph}
          </div>
        </td>
      </tr>

      <!-- Star Rating Visual -->
      <tr>
        <td style="padding:28px 40px 0;">
          <p style="margin:0 0 8px;font-size:18px;font-weight:700;color:#102a4c;text-align:center;">How was your experience?</p>
          <p style="margin:0 0 15px;font-size:13px;color:#607d9f;text-align:center;">Select a rating to send it instantly — no sign-in required.</p>
          <table width="100%" cellpadding="0" cellspacing="0">
            ${ratingRows.map((r) => `
            <tr>
              <td style="padding:6px 0;">
                <a href="${surveyUrl}&rating=${r.stars}" style="display:block;text-decoration:none;">
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #d8e5f3;border-left:4px solid ${r.color};border-radius:10px;overflow:hidden;box-shadow:0 2px 5px rgba(18,60,110,0.04);">
                    <tr>
                      <td style="padding:12px 16px;width:40px;text-align:center;">
                        <span style="display:inline-block;min-width:24px;padding:3px 0;border-radius:12px;background:#f4f8fd;font-size:14px;font-weight:700;color:${r.color};">${r.stars}</span>
                      </td>
                      <td style="padding:12px 8px;">
                        ${stars(r.stars)}
                      </td>
                      <td style="padding:12px 16px;text-align:right;">
                        <span style="font-size:13px;font-weight:700;color:${r.color};">${r.label}</span>
                      </td>
                    </tr>
                  </table>
                </a>
              </td>
            </tr>`).join("")}
          </table>
        </td>
      </tr>

      <!-- CTA Button -->
      <tr>
        <td style="padding:28px 40px 0;text-align:center;">
          <a href="${surveyUrl}" style="display:inline-block;background:linear-gradient(135deg,#2563eb,#1854a5);color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 34px;border-radius:9px;letter-spacing:0.2px;box-shadow:0 6px 14px rgba(37,99,235,0.25);">
            Share detailed feedback
          </a>
          <p style="margin:12px 0 0;font-size:12px;color:#7185a0;">Or select one of the ratings above to submit it directly.</p>
        </td>
      </tr>

      <!-- Comment Section -->
      <tr>
        <td style="padding:20px 40px 0;">
          <div style="border:1px solid #d8e5f3;border-radius:10px;padding:18px 20px;background:#f7fbff;">
            <p style="margin:0 0 10px;font-size:14px;font-weight:700;color:#163d70;">Add an optional comment</p>
            <div style="background:#ffffff;border:1px solid #d8e5f3;border-radius:7px;padding:12px;min-height:72px;">
              <p style="margin:0;font-size:13px;color:#607d9f;font-style:italic;">Open the full survey to add detailed comments, suggestions, or recognition for the team.</p>
            </div>
            <div style="margin-top:12px;text-align:right;">
              <a href="${surveyUrl}" style="display:inline-block;background:#163d70;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:9px 22px;border-radius:7px;">
                Open full survey &rarr;
              </a>
            </div>
          </div>
        </td>
      </tr>

      <!-- Footer -->
      <tr>
        <td style="padding:25px 40px 30px;border-top:1px solid #edf3f9;margin-top:26px;">
          <p style="margin:0;font-size:12px;color:#7a91ac;text-align:center;line-height:1.6;">
            This survey was sent because your request <strong>${params.requestId}</strong> was completed.<br>
            Si-Ware Systems &bull; ${functionLabel}
          </p>
        </td>
      </tr>

    </table>
  </td></tr>
</table>
</body>
</html>`

  const surveyLogoBuffer = getLogoBuffer()
  await sendMailWithRetry(transporter, {
    from: resolveFromAddress(`Si-Ware ${functionLabel}`, emailFn),
    to: params.requesterEmail,
    subject,
    html,
    headers: { "X-ARP-Request-ID": params.requestId },
    ...(surveyLogoBuffer ? {
      attachments: [{
        filename: "siware-logo.png",
        content: surveyLogoBuffer,
        cid: "siware-logo",
        contentType: "image/png",
      }],
    } : {}),
  })
}

/**
 * Purchase Approval Request email.
 *
 * Fired when a Purchase request transitions to "Awaiting Approval" status.
 * Goes To: the selected Direct Manager (Cc: requester + Administration
 * Team + helpdesk). Contains every field needed to decide plus two
 * one-shot signed buttons — Approve and Reject — that the manager can
 * click straight from their inbox.
 */
export async function sendPurchaseApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  itemTitle?: string
  description?: string
  category?: string
  platform?: string
  supplier?: string
  productUrl?: string
  quantity?: number
  estimatedPrice?: number
  costCenter?: string
  businessJustification?: string
  notes?: string
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter()
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("purchase", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }
  const linkRow = (label: string, value?: string | null) => {
    if (!value) return ""
    const safe = escapeHtml(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;"><a href="${safe}" style="color:#2563eb;text-decoration:none;word-break:break-all;">${safe}</a></td>
      </tr>`
  }

  const priceDisplay = typeof params.estimatedPrice === "number"
    ? `${params.estimatedPrice.toLocaleString()} EGP`
    : "—"

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Cost Center", params.costCenter)}
        ${row("Item", params.itemTitle)}
        ${row("Description", params.description)}
        ${row("Category", params.category)}
        ${row("Platform", params.platform)}
        ${row("Supplier", params.supplier)}
        ${linkRow("Product URL", params.productUrl)}
        ${row("Quantity", params.quantity)}
        ${row("Estimated price", priceDisplay)}
        ${row("Business justification", params.businessJustification)}
        ${params.notes ? row("Notes", params.notes) : ""}
      </table>`

  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Purchase Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Admin Helpdesk Portal &nbsp;·&nbsp; adminhelpdesk@si-ware.com</p>
  </div>
</body></html>`

  // Manager email — has Approve / Reject action buttons
  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} purchase request requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  // CC email — read-only copy, no action buttons
  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A purchase request is <strong>awaiting approval</strong> from the Direct Manager. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  // Send action email to manager only (no CC on this one)
  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Admin Helpdesk"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  // Send read-only notification to CC recipients (no action URLs exposed)
  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Admin Helpdesk"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * sendShippingApprovalEmail
 *
 * Fired when a Shipping request transitions to "Awaiting Approval" status.
 * Goes To: the selected Direct Manager (Cc: requester + Administration
 * Team + helpdesk). Contains every field needed to decide plus two
 * one-shot signed buttons — Approve and Reject — that the manager can
 * click straight from their inbox.
 */
export async function sendShippingApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  direction?: string
  carrier?: string
  trackingNumber?: string
  poNumber?: string
  costCenter?: string
  expectedDeliveryDate?: string
  description?: string
  notes?: string
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter()
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("shipping", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Direction", params.direction === "sending" ? "Export (Outgoing)" : "Import (Incoming)")}
        ${row("Carrier", params.carrier)}
        ${row("Tracking Number", params.trackingNumber)}
        ${row("PO Number", params.poNumber)}
        ${row("Cost Center", params.costCenter)}
        ${row("Expected Delivery Date", params.expectedDeliveryDate)}
        ${row("Description", params.description)}
        ${params.notes ? row("Notes", params.notes) : ""}
      </table>`

  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Shipping Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Admin Helpdesk Portal &nbsp;·&nbsp; adminhelpdesk@si-ware.com</p>
  </div>
</body></html>`

  // Manager email — has Approve / Reject action buttons
  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} shipping request requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  // CC email — read-only copy, no action buttons
  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A shipping request is <strong>awaiting approval</strong> from the Direct Manager. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  // Send action email to manager only (no CC on this one)
  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Admin Helpdesk"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  // Send read-only notification to CC recipients (no action URLs exposed)
  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Admin Helpdesk"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * sendTravelApprovalEmail
 *
 * Fired when a Travel request transitions to "Awaiting Approval" status.
 * Goes To: the selected Direct Manager (Cc: requester + Administration
 * Team + helpdesk). Contains every field needed to decide plus two
 * one-shot signed buttons — Approve and Reject — that the manager can
 * click straight from their inbox.
 */
export async function sendTravelApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  travelType?: string
  authorizedManager?: string
  costCenter?: string
  division?: string
  destination?: string
  dateFrom?: string
  dateTo?: string
  purposeOfTrip?: string
  tripServices?: string[]
  hotelNameOrLink?: string
  flightNameOrLink?: string
  tripAllowance?: number
  airTicket?: number
  hotel?: number
  transportationCarRental?: number
  others?: string
  othersAmount?: number
  currency?: string
  estimatedTotalCosts?: number
  paymentMethod?: string
  paymentAmount?: number
  cashAmount?: number
  creditCardAmount?: number
  paymentCurrency?: string
  notes?: string
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter()
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("travel", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }

  const linkRow = (label: string, value?: string | null) => {
    if (!value) return ""
    // Check if it's a URL
    const isUrl = value.startsWith("http://") || value.startsWith("https://")
    const safe = escapeHtml(value)
    if (isUrl) {
      return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;"><a href="${safe}" style="color:#14b8a6;text-decoration:none;word-break:break-all;">${safe}</a></td>
      </tr>`
    }
    return row(label, value)
  }

  const travelTypeDisplay = params.travelType === "visa_application" ? "Visa Application" : "Hotel & Flight Reservation"
  const servicesDisplay = Array.isArray(params.tripServices) && params.tripServices.length > 0 ? params.tripServices.join(", ") : ""
  const paymentMethodDisplay = params.paymentMethod === "cash" ? "Cash"
    : params.paymentMethod === "company_credit_card" ? "Company Credit Card"
    : params.paymentMethod === "both" ? "Both (Cash + Credit Card)" : params.paymentMethod || "—"
  const cur = params.currency || "EGP"
  const pcur = params.paymentCurrency || cur

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Request Type", travelTypeDisplay)}
        ${row("Authorized Manager", params.authorizedManager)}
        ${row("Cost Center", params.costCenter)}
        ${row("Division", params.division)}
        ${row("Destination", params.destination)}
        ${params.dateFrom && params.dateTo ? row("Travel Dates", `${params.dateFrom}  →  ${params.dateTo}`) : ""}
        ${params.purposeOfTrip ? row("Purpose of Trip", params.purposeOfTrip) : ""}
        ${servicesDisplay ? row("Trip Services", servicesDisplay) : ""}
        ${params.hotelNameOrLink ? linkRow("Hotel", params.hotelNameOrLink) : ""}
        ${params.flightNameOrLink ? linkRow("Flight", params.flightNameOrLink) : ""}
        ${row("Trip Allowance", params.tripAllowance != null ? `${params.tripAllowance} ${cur}` : "")}
        ${row("Air Ticket", params.airTicket != null ? `${params.airTicket} ${cur}` : "")}
        ${row("Hotel Cost", params.hotel != null ? `${params.hotel} ${cur}` : "")}
        ${row("Transportation / Car", params.transportationCarRental != null ? `${params.transportationCarRental} ${cur}` : "")}
        ${params.others ? row(`Others (${params.others})`, `${params.othersAmount || 0} ${cur}`) : ""}
        ${row("Estimated Total", params.estimatedTotalCosts != null ? `${params.estimatedTotalCosts} ${cur}` : "")}
        ${row("Payment Method", paymentMethodDisplay)}
        ${params.paymentMethod === "both"
          ? row("Cash / Credit Card Split", `${params.cashAmount || 0} / ${params.creditCardAmount || 0} ${pcur}`)
          : row("Payment Amount", `${params.paymentAmount || 0} ${pcur}`)}
        ${params.notes ? row("Notes", params.notes) : ""}
      </table>`

  // Exact same wrapper as Purchase
  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Travel Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Admin Helpdesk Portal &nbsp;·&nbsp; adminhelpdesk@si-ware.com</p>
  </div>
</body></html>`

  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} travel request requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A travel request is <strong>awaiting approval</strong> from the Authorized Manager. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Admin Helpdesk"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Admin Helpdesk"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * sendReimbursementApprovalEmail
 *
 * Fired when a Finance Reimbursement request transitions to "Awaiting
 * Approval" status. Goes To: the selected Direct Manager (Cc: requester +
 * Finance Team + helpdesk). Contains the expense details plus two one-shot
 * signed buttons — Approve and Reject.
 */
export async function sendReimbursementApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  amount?: number
  currency?: string
  totalsByCurrency?: Record<string, number>
  expenseRows?: Array<Record<string, any>>
  costCenter?: string
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter("finance")
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("finance_reimbursement", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }

  const currencyTotals = Object.entries(params.totalsByCurrency ?? {})
    .filter(([, amount]) => Number(amount) > 0)
    .map(([currency, amount]) => `${Number(amount).toLocaleString()} ${currency}`)
  const amountDisplay = currencyTotals.length > 0
    ? currencyTotals.join(" · ")
    : typeof params.amount === "number"
      ? `${params.amount.toLocaleString()} ${params.currency ?? ""}`.trim()
      : "—"

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Amount", amountDisplay)}
        ${row("Cost center", params.costCenter)}
      </table>`
  const lineItemsTable = financeLineItemsTable(
    ["Description", "Cost center", "Invoice", "Refund"],
    (params.expenseRows ?? []).map((item) => [item.description || item.otherDescription || "—", item.costCenter || "—", money(item.invoiceAmount, item.invoiceCurrency), money(item.refundAmount, item.refundCurrency)]),
    params.totalsByCurrency,
  )

  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Reimbursement Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Finance Team &nbsp;·&nbsp; ap@si-ware.com</p>
  </div>
</body></html>`

  // Manager email — has Approve / Reject action buttons
  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} reimbursement request requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  // CC email — read-only copy, no action buttons
  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A reimbursement request is <strong>awaiting approval</strong> from the Direct Manager. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Finance Team", "finance"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Finance Team", "finance"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * Send the Travel Reimbursement approval-request email to the trip's
 * Authorized Manager (with one-click Approve / Reject buttons), and a
 * read-only copy to CC recipients (requester, Finance Team + helpdesk).
 * Same shape as `sendReimbursementApprovalEmail`, but for the Authorized
 * Manager + travel-context fields instead of Direct Manager + expense date.
 */
export async function sendTravelReimbursementApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  amount?: number
  currency?: string
  totalsByCurrency?: Record<string, number>
  expenseRows?: Array<Record<string, any>>
  costCenter?: string
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter("finance")
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("finance_travel_reimbursement", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }

  const currencyTotals = Object.entries(params.totalsByCurrency ?? {})
    .filter(([, amount]) => Number(amount) > 0)
    .map(([currency, amount]) => `${Number(amount).toLocaleString()} ${currency}`)
  const amountDisplay = currencyTotals.length > 0
    ? currencyTotals.join(" · ")
    : typeof params.amount === "number"
      ? `${params.amount.toLocaleString()} ${params.currency ?? ""}`.trim()
      : "—"

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Amount", amountDisplay)}
        ${row("Cost center", params.costCenter)}
      </table>`
  const travelLineItems = (params.expenseRows ?? []).map((item) => {
    const legacy = legacyTravelRowAmount(item)
    const invoice = item.invoiceAmount !== undefined && item.invoiceAmount !== null
      ? { amount: Number(item.invoiceAmount), currency: item.invoiceCurrency }
      : legacy
    const refund = item.refundAmount !== undefined && item.refundAmount !== null
      ? { amount: Number(item.refundAmount), currency: item.refundCurrency }
      : legacy
    return { item, invoice, refund }
  })
  const normalizedRefundTotals = travelLineItems.reduce<Record<string, number>>((totals, { refund }) => {
    if (refund && Number.isFinite(refund.amount)) totals[refund.currency] = (totals[refund.currency] ?? 0) + refund.amount
    return totals
  }, {})
  const lineItemsTable = financeLineItemsTable(
    ["Description", "Invoice", "Refund"],
    travelLineItems.map(({ item, invoice, refund }) => {
      return [
        item.description === "Others" ? item.otherDescription || "Others" : item.description || "—",
        invoice ? money(invoice.amount, invoice.currency) : "—",
        refund ? money(refund.amount, refund.currency) : "—",
      ]
    }),
    normalizedRefundTotals,
  )

  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Travel Reimbursement Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Finance Team &nbsp;·&nbsp; ap@si-ware.com</p>
  </div>
</body></html>`

  // Manager email — has Approve / Reject action buttons
  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} travel reimbursement request requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  // CC email — read-only copy, no action buttons
  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A travel reimbursement request is <strong>awaiting approval</strong> from the Authorized Manager. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Finance Team", "finance"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Finance Team", "finance"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * Send the Pre Paid Invoice approval-request email to the Finance-Team-
 * chosen approver (with one-click Approve / Reject buttons), and a
 * read-only copy to CC recipients. Unlike the other Finance approval
 * emails, the recipient here isn't sourced from Company Data — Finance can
 * point this at any portal user or a free-typed email address.
 */
export async function sendInvoicePaymentApprovalEmail(params: {
  to: string
  cc?: string[]
  managerName?: string
  requestId: string
  requestTitle: string
  supplier?: string
  poNumbers?: string[]
  amount?: number
  currency?: string
  paymentMethod?: string
  invoiceRows?: Array<Record<string, any>>
  totalsByCurrency?: Record<string, number>
  requesterName?: string
  requesterEmail?: string
  approveUrl: string
  rejectUrl: string
}) {
  const transporter = createTransporter("finance")
  const baseUrl = getBaseUrl()
  const requestUrl = `${baseUrl}${requestDetailPathForModule("finance_invoice_payment", params.requestId)}`
  const logoBuffer = getLogoBuffer()

  const subject = `Approval needed: ${params.requestTitle} — ${params.requestId}`

  const row = (label: string, value?: string | number | null) => {
    const v = value == null || value === "" ? "—" : String(value)
    return `
      <tr>
        <td style="padding:8px 14px;color:#475569;font-size:12px;border-bottom:1px solid #e2e8f0;width:180px;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 14px;color:#0f172a;font-size:13px;border-bottom:1px solid #e2e8f0;vertical-align:top;">${escapeHtml(v)}</td>
      </tr>`
  }

  const invoiceTotals: Record<string, number> = {}
  for (const item of params.invoiceRows ?? []) {
    if (typeof item.currency === "string" && Number.isFinite(item.amount)) {
      invoiceTotals[item.currency] = (invoiceTotals[item.currency] ?? 0) + item.amount
    }
  }
  const totals = Object.keys(invoiceTotals).length ? invoiceTotals : params.totalsByCurrency
  const amountDisplay = Object.entries(totals ?? {}).map(([currency, amount]) => money(amount, currency)).join(" · ")
    || (typeof params.amount === "number" ? money(params.amount, params.currency) : "—")
  const poDisplay = params.poNumbers && params.poNumbers.length > 0 ? params.poNumbers.join(", ") : undefined

  const detailsTable = `
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;background:#f8fafc;">
        ${row("Requested by", params.requesterName)}
        ${row("Requester email", params.requesterEmail)}
        ${row("Supplier", params.supplier)}
        ${row("PO number(s)", poDisplay)}
        ${row("Amount", amountDisplay)}
        ${row("Method", params.paymentMethod)}
      </table>`
  const lineItemsTable = financeLineItemsTable(
    ["Supplier", "PO / contract", "Amount", "Method"],
    (params.invoiceRows ?? []).map((item) => [item.supplier || item.supplierName || "—", item.poNumber || item.otherDescription || "—", money(item.amount, item.currency), item.paymentMethod || "—"]),
    totals,
  )

  const wrapper = (body: string) => `<!doctype html>
<html><body style="margin:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 16px;">
    ${logoBuffer ? `<div style="text-align:center;margin-bottom:24px;"><img src="cid:siware-logo" alt="Si-Ware" style="height:36px;"></div>` : ""}
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,.04);">
      <div style="background:linear-gradient(135deg,#1e40af,#2563eb);color:#fff;padding:24px 28px;">
        <p style="margin:0;font-size:11px;opacity:.85;text-transform:uppercase;letter-spacing:1px;">Pre Paid Invoice Approval Request</p>
        <h1 style="margin:6px 0 0;font-size:22px;font-weight:600;">${escapeHtml(params.requestTitle)}</h1>
        <p style="margin:8px 0 0;font-size:13px;opacity:.9;">${escapeHtml(params.requestId)}</p>
      </div>
      ${body}
    </div>
    <p style="text-align:center;margin:18px 0 0;font-size:12px;color:#94a3b8;">Si-Ware Systems Finance Team &nbsp;·&nbsp; ap@si-ware.com</p>
  </div>
</body></html>`

  // Manager email — has Approve / Reject action buttons
  const managerHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">${params.managerName ? `Hi ${escapeHtml(params.managerName)}, a` : "A"} pre paid vendor invoice requires your approval. Please review the details below and click <strong>Approve</strong> or <strong>Reject</strong>.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:28px;text-align:center;background:#fff;">
        <a href="${params.approveUrl}" style="display:inline-block;background:#10b981;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Approve</a>
        <a href="${params.rejectUrl}"  style="display:inline-block;background:#ef4444;color:#fff;font-weight:600;padding:12px 32px;border-radius:8px;text-decoration:none;font-size:14px;margin:6px 8px;">Reject</a>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Or <a href="${requestUrl}" style="color:#2563eb;">open the request in the portal</a> to take action there.</p>
        <p style="margin:8px 0 0;font-size:11px;color:#94a3b8;">These buttons are single-use links; they stop working once a decision is recorded or the request status changes.</p>
      </div>`)

  // CC email — read-only copy, no action buttons
  const ccHtml = wrapper(`
      <div style="padding:24px 28px 8px;">
        <p style="margin:0 0 8px;font-size:14px;color:#334155;">A pre paid vendor invoice request is <strong>awaiting approval</strong>. This is an informational copy — no action is required from you.</p>
      </div>
      ${detailsTable}
      ${lineItemsTable}
      <div style="padding:20px 28px;text-align:center;background:#fff;">
        <a href="${requestUrl}" style="display:inline-block;background:#2563eb;color:#fff;font-weight:600;padding:10px 28px;border-radius:8px;text-decoration:none;font-size:14px;">View Request in Portal</a>
      </div>`)

  const attachments = logoBuffer ? [{
    filename: "siware-logo.png",
    content: logoBuffer,
    cid: "siware-logo",
    contentType: "image/png",
  }] : []

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Finance Team", "finance"),
    to: params.to,
    subject,
    html: managerHtml,
    attachments,
  })

  if (params.cc && params.cc.length > 0) {
    await sendMailWithRetry(transporter, {
      from: resolveFromAddress("Si-Ware Finance Team", "finance"),
      to: params.cc,
      subject: `[CC] ${subject}`,
      html: ccHtml,
      attachments,
    })
  }
}

/**
 * Send feedback status change notification email
 * Notifies the feedback submitter when admin updates feedback status
 */
export async function sendFeedbackStatusChangeEmail(
  feedback: { id: string; userId: string; userEmail: string; userName: string; title: string; comment: string },
  newStatus: string,
  updatedBy: string
) {
  const transporter = createTransporter()
  const logoBuffer = getLogoBuffer()

  const statusDisplay = newStatus
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

  const legacyHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0;">
        <h1 style="margin: 0; font-size: 24px;">Feedback Status Updated</h1>
      </div>

      <div style="background: #f9fafb; padding: 30px; border-radius: 0 0 8px 8px; border: 1px solid #e5e7eb;">
        <p style="color: #374151; font-size: 16px; margin: 0 0 20px 0;">Hi ${feedback.userName},</p>

        <p style="color: #374151; font-size: 14px; margin: 0 0 15px 0;">
          Your feedback has been reviewed and updated by <strong>${updatedBy}</strong>.
        </p>

        <div style="background: white; border-left: 4px solid #14b8a6; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Feedback</p>
          <h3 style="margin: 0 0 8px 0; color: #111827; font-size: 16px;">${feedback.title}</h3>
          <p style="margin: 0; color: #374151; font-size: 13px; line-height: 1.5;">${feedback.comment.substring(0, 200)}${feedback.comment.length > 200 ? "..." : ""}</p>
        </div>

        <div style="background: white; border: 1px solid #e5e7eb; padding: 15px; margin: 20px 0; border-radius: 4px;">
          <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">New Status</p>
          <div style="display: inline-block; background: #14b8a6; color: white; padding: 6px 12px; border-radius: 4px; font-weight: bold; font-size: 14px;">
            ${statusDisplay}
          </div>
        </div>

        <p style="color: #374151; font-size: 14px; margin: 20px 0 0 0;">
          <a href="${process.env.NEXTAUTH_URL || "http://localhost:3003"}/admin/portal-feedback" style="color: #14b8a6; text-decoration: none; font-weight: bold;">
            View Feedback in Portal →
          </a>
        </p>
      </div>

      <div style="background: #f3f4f6; padding: 15px; text-align: center; border-radius: 0 0 8px 8px; font-size: 12px; color: #6b7280;">
        <p style="margin: 0;">Admin Helpdesk Portal • Si-Ware Systems</p>
      </div>
    </div>
  `

  const html = formalEmailShell({
    eyebrow: "Si-Ware Portal · Administration Team",
    title: "Feedback status updated",
    reference: `New status: ${statusDisplay}`,
    footer: "Si-Ware Systems · Administration Team",
    hasLogo: Boolean(logoBuffer),
    body: `<div style="padding:28px 40px 32px;color:#334155;font-size:14px;line-height:1.65;">
      <p style="margin:0 0 14px;">Hello ${escapeHtml(feedback.userName)},</p>
      <p style="margin:0 0 20px;">Your feedback has been reviewed and updated by <strong>${escapeHtml(updatedBy)}</strong>.</p>
      <div style="background:#f7fbff;border:1px solid #d7e8fa;border-left:4px solid #2563eb;border-radius:10px;padding:16px 18px;">
        <p style="margin:0 0 7px;color:#52739b;font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">Feedback</p>
        <p style="margin:0 0 7px;color:#102a4c;font-size:16px;font-weight:700;">${escapeHtml(feedback.title)}</p>
        <p style="margin:0;color:#526b88;font-size:13px;line-height:1.55;">${escapeHtml(feedback.comment.substring(0, 200))}${feedback.comment.length > 200 ? "..." : ""}</p>
      </div>
      <div style="margin-top:22px;text-align:center;"><a href="${getBaseUrl()}/admin/portal-feedback" style="display:inline-block;background:#2563eb;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:8px;">View feedback in the portal</a></div>
    </div>`,
  })

  await sendMailWithRetry(transporter, {
    from: resolveFromAddress("Si-Ware Admin Helpdesk"),
    to: feedback.userEmail,
    subject: `Feedback Status Updated: ${statusDisplay}`,
    html,
    ...(logoBuffer ? {
      attachments: [{ filename: "siware-logo.png", content: logoBuffer, cid: "siware-logo", contentType: "image/png" }],
    } : {}),
  })
}

type ContractRenewalDetails = {
  employeeName: string
  managerName?: string | null
  employeeId?: string
  title?: string
  department?: string
  startDate?: string
  lastRenewalDate?: string
  contractEnd: string
  noticeNumber: number
  noticeDate: string
  decisionDeadline: string
  preview?: boolean
}

function contractRenewalMessage(details: ContractRenewalDetails, cycleId: string, managerEmail: string) {
  const logo = getLogoBuffer()
  // A live link needs to remain usable for the full Cairo deadline day.
  // The decision handler enforces the earlier Cairo cutoff before saving.
  const linkLifetime = details.preview ? undefined :
    Math.max(72 * 60 * 60, Math.ceil((Date.parse(details.decisionDeadline + "T23:59:59Z") - Date.now()) / 1000))
  const decisions = (["approve", "reject"] as const).map(action => {
    const token = signApprovalToken(`contract-renewal:${cycleId}`, action, managerEmail, linkLifetime)
    return {
      label: action === "approve" ? "Approve renewal" : "Reject renewal",
      color: action === "approve" ? "#047857" : "#b91c1c",
      url: `${getBaseUrl()}/api/contract-renewals/${encodeURIComponent(cycleId)}/${action}?token=${token}`,
    }
  })
  const noticeName = ["First Notification", "Second Notification", "Third Notification"][details.noticeNumber - 1]
  const daysToDeadline = Math.round((Date.parse(details.decisionDeadline) - Date.parse(details.noticeDate)) / 86400000)
  const deadlineMessage = daysToDeadline > 0
    ? `${details.noticeNumber === 3 ? "This is the final notification. " : ""}Please submit your decision by ${details.decisionDeadline}. ${daysToDeadline} ${daysToDeadline === 1 ? "day remains" : "days remain"} until the decision deadline.`
    : daysToDeadline === 0
      ? `This is the final notification. The decision deadline is today, ${details.decisionDeadline}. Please submit your decision today.`
      : `This is the final notification. The decision deadline of ${details.decisionDeadline} has passed. Please submit your decision as soon as possible.`
  const greeting = `Dear ${details.managerName?.trim() || "Manager"},`
  const introduction = "Please review the employee details below and decide whether the contract should be renewed."
  const previewMessage = details.preview ? "This is a personal test; your response will be recorded as a test in Contract Renewals." : ""
  const noticeLabel = `${noticeName} · ${details.noticeDate}${details.preview ? " · Personal preview" : ""}`
  const fields: [string, string | undefined][] = [
    ["Employee", details.employeeName],
    ["Employee ID", details.employeeId],
    ["Title", details.title],
    ["Department", details.department],
    ["Start date", details.startDate],
    ["Last renewal", details.lastRenewalDate],
    ["Contract end", details.contractEnd],
    ["Decision deadline", details.decisionDeadline],
  ]
  const rows = fields.map(([name, value]) => `<tr>
    <td style="padding:7px 0;color:#64748b;width:42%;">${escapeHtml(name)}</td>
    <td style="padding:7px 0;font-weight:600;">${escapeHtml(value || "—")}</td>
  </tr>`).join("")
  const title = "Contract renewal decision required"
  const html = formalEmailShell({
    eyebrow: "Si-Ware Portal · People Team", title,
    reference: noticeLabel, footer: "Si-Ware Systems · People Team", hasLogo: Boolean(logo),
    body: `<div style="padding:28px 40px 32px;color:#334155;font-size:14px;line-height:1.6;">
      <p>${escapeHtml(greeting)}</p><p>${escapeHtml(introduction)}</p><p><strong>Action Required:</strong> ${escapeHtml(deadlineMessage)}</p>${previewMessage ? `<p>${escapeHtml(previewMessage)}</p>` : ""}
      <table style="width:100%;border-collapse:collapse;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;">${rows}</table>
      <p style="text-align:center;margin:26px 0 0;">${decisions.map(({ label, color, url }) =>
        `<a href="${escapeHtml(url)}" style="display:inline-block;background:${color};color:#fff;text-decoration:none;padding:12px 20px;margin:4px;border-radius:8px;font-weight:700;">${label}</a>`
      ).join(" ")}</p>
    </div>`,
  })
  return {
    from: resolveFromAddress("Si-Ware - People Team Portal", "hr"),
    html,
    text: [title, noticeLabel, greeting, introduction, `Action Required: ${deadlineMessage}`, previewMessage, ...fields.map(([name, value]) => `${name}: ${value || "—"}`), ...decisions.map(d => `${d.label}: ${d.url}`)].filter(Boolean).join("\n"),
    ...(logo ? { attachments: [{ filename: "siware-logo.png", content: logo, cid: "siware-logo", contentType: "image/png" }] } : {}),
  }
}

export async function sendRenewalDeliveryTest(previewId: string, number: number, noticeDate: string, contractEnd: string, decisionDeadline: string, employee: RenewalEmployee, managerName?: string | null) {
  const details: ContractRenewalDetails = {
    employeeName: employee.fullName, managerName, employeeId: employee.employeeId, title: employee.title,
    department: employee.department, startDate: employee.startDate, lastRenewalDate: employee.lastRenewalDate,
    contractEnd, noticeNumber: number, noticeDate, decisionDeadline, preview: true,
  }
  await sendMailWithRetry(createTransporter("hr"), {
    ...contractRenewalMessage(details, previewId, renewalTestRecipient),
    to: renewalTestRecipient,
    subject: `[TEST] Action Required: Contract renewal – ${employee.fullName} – ${["First Notification", "Second Notification", "Third Notification"][number - 1]}`,
    headers: { "X-ARP-Audit-Title": "Contract renewal delivery test" },
  }, 1)
}

export async function sendContractRenewalEmail(params: ContractRenewalDetails & { to: string; cc: string[]; cycleId: string; managerEmail: string }) {
  await sendMailWithRetry(createTransporter("hr"), {
    ...contractRenewalMessage(params, params.cycleId, params.managerEmail),
    to: params.to, cc: params.cc.length ? params.cc : undefined,
    subject: `[Action Required] Contract renewal – ${params.employeeName} – ${["First Notification", "Second Notification", "Third Notification"][params.noticeNumber - 1]}`,
  })
}

export async function sendRenewalOutcomeEmail(params: {
  to: string[]; cc: string[]; employeeName: string; manager: string; approved: boolean; reason?: string; preview: boolean
}) {
  const title = `Contract renewal ${params.approved ? "approved" : "rejected"}`
  const message = `${params.manager} ${params.approved ? "approved" : "rejected"} the renewal for ${params.employeeName}.`
  const instruction = params.preview ? "This is a sample HR outcome for your personal test."
    : params.approved ? "Open Contract Renewals to enter the new last renewal date." : "The decision and reason are available in Contract Renewals."
  const url = `${getBaseUrl()}/departments/hr/contract-renewals?tab=decisions`
  const logo = getLogoBuffer()
  const reason = params.reason ? `${params.approved ? "Comment" : "Reason"}: ${params.reason}` : ""
  await sendMailWithRetry(createTransporter("hr"), {
    from: resolveFromAddress("People Team", "hr"),
    to: params.preview ? renewalTestRecipient : params.to,
    cc: params.preview || !params.cc.length ? undefined : params.cc,
    subject: `${params.preview ? "[TEST] " : ""}${title} – ${params.employeeName}`,
    headers: { "X-ARP-Audit-Title": title },
    text: [message, reason, instruction, url].filter(Boolean).join("\n"),
    html: formalEmailShell({
      eyebrow: "Si-Ware Portal · People Team", title, footer: "Si-Ware Systems · People Team", hasLogo: Boolean(logo),
      body: `<div style="padding:28px 40px;color:#334155"><p>${escapeHtml(message)}</p>${reason ? `<p>${escapeHtml(reason)}</p>` : ""}<p>${instruction}</p><p><a href="${escapeHtml(url)}">Open Contract Renewals</a></p></div>`,
    }),
    ...(logo ? { attachments: [{ filename: "siware-logo.png", content: logo, cid: "siware-logo", contentType: "image/png" }] } : {}),
  })
}

export async function sendRenewalHrReminderEmail(params: {
  to: string[]; cc: string[]; employeeName: string; employeeId?: string; manager: string; contractEnd: string;
  kind: "escalation" | "hr_action_reminder"; decision?: "renew" | "not_renew"; reason?: string;
  finalNoticeSent: boolean
}) {
  const title = params.kind === "escalation" ? "Contract renewal needs HR attention"
    : params.decision === "renew" ? "Approved contract awaiting signing" : "Rejected contract awaiting closure"
  const escalationMessage = params.finalNoticeSent
    ? "The decision deadline has passed and the manager has not recorded a decision. Please follow up with the manager."
    : "The contract has ended without delivery of the final renewal notice or a recorded manager decision. Please follow up with the manager and confirm the next HR action."
  const message = params.kind === "escalation"
    ? escalationMessage
    : params.decision === "renew" ? "Please confirm the signed contract and update the renewal date before this contract ends."
    : "Please record the final HR action and effective date to close this rejected renewal."
  const url = `${getBaseUrl()}/departments/hr/contract-renewals?tab=${params.kind === "escalation" ? "notifications" : "decisions"}`
  const rows = [["Employee", params.employeeName], ["Employee ID", params.employeeId || "—"],
    ["Manager", params.manager], ["Contract end", params.contractEnd], ["Manager comment", params.reason || "—"]]
  const logo = getLogoBuffer()
  await sendMailWithRetry(createTransporter("hr"), {
    from: resolveFromAddress("People Team", "hr"), to: params.to, cc: params.cc.length ? params.cc : undefined,
    subject: `[HR action] ${title} – ${params.employeeName}`, headers: { "X-ARP-Audit-Title": title },
    text: [message, ...rows.map(([label, value]) => `${label}: ${value}`), url].join("\n"),
    html: formalEmailShell({ eyebrow: "Si-Ware Portal · People Team", title, hasLogo: Boolean(logo), footer: "Si-Ware Systems · People Team",
      body: `<div style="padding:28px 40px;color:#334155"><p>${escapeHtml(message)}</p><table style="width:100%">${rows.map(([label, value]) => `<tr><td style="padding:8px 0;color:#475569">${escapeHtml(label)}</td><td style="padding:8px 0">${escapeHtml(value)}</td></tr>`).join("")}</table><p><a href="${escapeHtml(url)}">Open Contract Renewals</a></p></div>`,
    }),
    ...(logo ? { attachments: [{ filename: "siware-logo.png", content: logo, cid: "siware-logo", contentType: "image/png" }] } : {}),
  })
}
