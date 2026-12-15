import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { verifyApprovalToken } from "@/lib/approvalToken"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { readRenewalStore, recordRenewalDecision, recordRenewalTestDecision } from "@/lib/contractRenewalStore"
import { finalRenewalNoticesForManager, isRenewalDecisionClosed, resolveRenewalManager } from "@/lib/contractRenewals"
import { notifyRenewalOutcome } from "@/lib/contractRenewalService"
import { canReceiveRenewalTest } from "@/lib/contractRenewalTest"
import type { RenewalNotification } from "@/lib/contractRenewals"

export const runtime = "nodejs"
type Context = { params: Promise<{ id: string; action: string }> }
function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function page(title: string, message: string, status = 200, content = "") {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} · People Team</title>
    <style>
      *{box-sizing:border-box}body{margin:0;padding:clamp(1rem,7vh,5rem) 1rem;background:#f3f6fa;color:#172a43;font:16px/1.55 "Segoe UI",Arial,sans-serif}
      main{max-width:38rem;margin:auto;background:white;border:1px solid #d8e1ec;border-radius:12px;box-shadow:0 8px 30px rgba(29,55,87,.07);overflow:hidden}
      header,section{padding:clamp(1.25rem,4vw,2.25rem)}header{display:flex;align-items:center;gap:1rem;border-bottom:1px solid #dce4ec;padding-block:1.1rem}
      header img{display:block;width:106px;height:auto}header span{padding-left:1rem;border-left:1px solid #d1dbe6;font-size:.88rem;color:#475a70}
      h1{margin:0;font-size:clamp(1.5rem,4vw,2rem);line-height:1.18;letter-spacing:-.025em}p{margin:.65rem 0 0;color:#475a70}
      dl{margin:1.5rem 0}dl div{display:grid;grid-template-columns:8rem 1fr;gap:1rem;padding:.7rem 0;border-bottom:1px solid #e5ebf2}
      dt{color:#526579}dd{margin:0;font-weight:550;overflow-wrap:anywhere;white-space:pre-wrap}
      .delivery{font-size:.9rem}form{margin-top:1.5rem}label,textarea{display:block;width:100%}textarea{font:inherit;padding:.65rem;margin:.4rem 0;border:1px solid #768493;border-radius:6px}
      button,.action{display:inline-block;margin-top:1.25rem;padding:.65rem 1.1rem;border:0;border-radius:6px;background:#174f79;color:white;font:600 .95rem/1.5 "Segoe UI",Arial,sans-serif;cursor:pointer;text-decoration:none}
      button:hover,.action:hover{background:#103e60}:focus-visible{outline:3px solid #197cb3;outline-offset:3px}
      @media(max-width:28rem){dl div{grid-template-columns:1fr;gap:.15rem}.action{width:100%;text-align:center}}
    </style></head><body><main><header><img src="/siware-logo.png" alt="Si-Ware Systems"><span>People Team</span></header>
    <section><h1>${escape(title)}</h1><p>${escape(message)}</p>${content}</section></main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } })
}

type ReceiptMode = "live" | "personal" | "sample"
function decisionReceipt(name: string, approved: boolean, comment: string, actor: string, delivery: RenewalNotification["status"] | "hr_recorded" | undefined, mode: ReceiptMode) {
  const preview = mode !== "live"
  const outcome = approved ? "approval" : "rejection"
  const fields = [["Employee", name], ["Recorded by", actor], [approved ? "Note for the People Team" : "Rejection reason", comment || "No comment provided."]]
  const details = fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")
  const recipient = preview ? actor : "the People Team"
  const email = delivery === "sent" ? `The ${preview ? "test " : ""}${outcome} notification was sent to ${recipient}.`
    : delivery === "hr_recorded" ? "HR recorded this approval during renewal setup."
    : delivery === "failed" ? `Your decision was saved, but the notification to ${recipient} could not be sent.`
    : delivery === "dry_run" ? "Dry-run mode is on. The People Team email was recorded as a preview."
    : delivery === "pending" ? `The notification to ${recipient} is pending.` : "Email delivery has not been confirmed."
  const title = `Contract renewal ${approved ? "approved" : "rejected"}`
  const summary = preview ? "Personal test. In live use, the People Team receives this decision and your note."
    : "The People Team can review this decision and your note in Contract Renewals."
  const link = preview ? `<a class="action" href="/departments/hr/contract-renewals?tab=${mode === "personal" ? "decisions" : "audit"}">${mode === "personal" ? "View renewal decisions" : "View notification audit"}</a>` : ""
  return page(title, summary, 200, `<dl>${details}</dl><p class="delivery">${escape(email)}</p>${link}`)
}

function outcomeStatus(notifications: RenewalNotification[], id: string, approved: boolean) {
  return notifications.find(n => n.cycleId === id && n.channel === "email" && n.stage === (approved ? "renewal_approved" : "renewal_rejected"))?.status
}

async function handle(request: Request, context: Context) {
  const { id, action } = await context.params
  if (action !== "approve" && action !== "reject") return page("Unknown decision", "Open the link from the renewal email.", 404)
  const url = new URL(request.url)
  const token = url.searchParams.get("token") || ""
  const verified = verifyApprovalToken(token, action)
  if (!verified.ok || !verified.managerEmail || verified.rid !== `contract-renewal:${id}`) {
    return page("Invalid or expired link", "Contact the People Team for a new renewal reminder.", 400)
  }
  const session = await auth()
  const actor = session?.user?.email?.trim().toLowerCase()
  if (!actor || url.searchParams.get("fresh") !== "1") {
    url.searchParams.set("fresh", "1")
    const login = new URL("/login", publicBaseUrl(request))
    login.searchParams.set("approval", "1")
    login.searchParams.set("callbackUrl", url.pathname + url.search)
    return NextResponse.redirect(login, 303)
  }
  const preview = id.startsWith("preview-")
  if (preview && (actor !== verified.managerEmail || !canReceiveRenewalTest(actor))) {
    return page("Manager sign-in required", "Reopen the original email link and sign in with the account it was issued to.", 403)
  }
  // Read the submission before checking current ownership and committing the decision.
  const submitted = request.method === "POST"
  const reason = submitted ? String((await request.formData()).get("reason") || "").trim() : ""
  const approved = action === "approve"
  const label = approved ? "Approve renewal" : "Reject renewal"
  let name = "Sample Employee"
  const employeeTest = id.startsWith("preview-employee-")
  if (employeeTest) {
    const store = readRenewalStore()
    const test = store.tests.find(t => t.id === id)
    if (!test) return page("Test replaced", "Open the latest test email for this employee.", 410)
    if (test.decision) {
      const approved = test.decision === "renew"
      return decisionReceipt(test.employeeName, approved, test.decisionComment || "", test.decisionBy || actor, outcomeStatus(store.notifications, id, approved), "personal")
    }
    name = test.employeeName
  }
  if (!preview) {
    const store = readRenewalStore()
    const cycle = store.cycles.find(c => c.id === id)
    const employee = store.employees.find(e => e.email === cycle?.employeeEmail)
    const managerEmail = resolveRenewalManager(employee?.managerEmail, store.employees)
    if (resolveRenewalManager(verified.managerEmail, store.employees) !== actor) {
      return page("Manager sign-in required", "Reopen the original email link and sign in with the account it was issued to.", 403)
    }
    if (!cycle || !employee?.isActive || !employee.renewalRequired || managerEmail !== actor) {
      return page("Renewal unavailable", "This renewal is no longer assigned to your account.", 403)
    }
    if (cycle.decision) {
      const approved = cycle.decision === "renew"
      const delivery = cycle.decisionSource === "hr_import" ? "hr_recorded" : outcomeStatus(store.notifications, id, approved)
      return decisionReceipt(employee.fullName, approved, cycle.decisionComment || "", cycle.decisionBy || "Unavailable", delivery, "live")
    }
    if (cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) || ["closed_renewed", "closed_not_renewed", "pending_google_update", "missed_before_portal"].includes(cycle.status)) {
      return page("Renewal closed", "Contact the People Team about the current contract.", 409)
    }
    if (isRenewalDecisionClosed(cycle, finalRenewalNoticesForManager(id, store.notifications, managerEmail, store.employees))) {
      return page("Decision deadline passed", "Contact the People Team about this renewal.", 409)
    }
    name = employee.fullName
  }
  if (!submitted || (!approved && !reason) || reason.length > 2000) {
    const form = `<form method="post"><label for="reason">${approved ? "Note for the People Team (optional)" : "Reason for rejection"}</label><textarea id="reason" name="reason" rows="4" maxlength="2000" ${approved ? "" : "required"}>${escape(reason.slice(0, 2000))}</textarea><button>${label}</button></form>`
    return page(preview ? `Personal test · ${label}` : label, submitted ? "Use up to 2,000 characters. A rejection requires a reason." :
      `${name}. ${preview ? "Only you receive the People Team notification for this test." : "The People Team will see your decision and any note you include."}`, submitted ? 400 : 200, form)
  }
  if (employeeTest && !recordRenewalTestDecision(id, approved ? "renew" : "not_renew", actor, reason)) {
    return page("Test unavailable", "Check the latest test status in Contract Renewals.", 409)
  }
  if (!preview && !recordRenewalDecision(id, approved ? "renew" : "not_renew", actor, reason || undefined, "manager")) {
    return page("Decision deadline passed", "Contact the People Team about this renewal.", 409)
  }
  const delivery = await notifyRenewalOutcome(id, name, actor, approved, reason || undefined)
  return decisionReceipt(name, approved, reason, actor, delivery, preview ? employeeTest ? "personal" : "sample" : "live")
}

export const GET = handle
export const POST = handle
