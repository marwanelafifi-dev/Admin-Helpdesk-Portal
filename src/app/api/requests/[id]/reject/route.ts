import { NextResponse } from "next/server"
import { verifyApprovalToken } from "@/lib/approvalToken"
import { requestStore } from "@/lib/requestStore"
import { resolveRequestManagerEmail, resolveRequestManagerName, makeDecisionEmail, deliverDecision } from "@/lib/approvalNotify"
import { commentsStore } from "@/lib/commentsStore"
import { auth } from "@/auth"
import { requestApproverLabel, requiresManagerApproval } from "@/lib/functionRegistry"
import { logApprovalAttempt } from "@/lib/approvalSecurity"
import { publicBaseUrl } from "@/lib/publicBaseUrl"

export const runtime = "nodejs"

const AWAITING_STATUSES = ["awaiting_approval"] as const

/**
 * GET  — validates token + manager, then shows an HTML form for the rejection reason.
 * POST — receives the form, applies the rejection with the reason as a comment.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const url = new URL(req.url)
  const token = url.searchParams.get("token") ?? ""

  const verified = verifyApprovalToken(token, "reject")
  if (!verified.ok) {
    logApprovalAttempt({ req, requestId: id, action: "reject", outcome: "denied", details: `Invalid rejection token (${verified.reason})` })
    return htmlResponse({ title: "Link expired or invalid", body: `<p>This rejection link can't be used. (${verified.reason})</p>` }, 400)
  }
  if (verified.rid !== id) {
    logApprovalAttempt({ req, requestId: id, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Token request ID mismatch" })
    return htmlResponse({ title: "Link mismatch", body: `<p>This token doesn't match this request.</p>` }, 400)
  }

  const all = requestStore.getAll()
  const request = all.find((r) => r.id === id)
  if (!request) {
    logApprovalAttempt({ req, requestId: id, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Request not found" })
    return htmlResponse({ title: "Request not found", body: `<p>The request could not be found.</p>` }, 404)
  }

  if (!requiresManagerApproval(request)) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Request is not eligible for manager approval" })
    return htmlResponse({ title: "Approval not required", body: `<p>This request does not require manager approval. No change made.</p>`, accent: "red" }, 403)
  }

  // Strict manager check — no legacy bypass
  const currentManager = resolveRequestManagerEmail(request)
  const approverLabel = requestApproverLabel(request)
  if (!verified.managerEmail || !currentManager || currentManager !== verified.managerEmail) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Token manager does not match the request manager" })
    return htmlResponse({
      title: "Not authorized",
      body: `<p>Only the request's ${approverLabel} can use this link.</p>`,
      accent: "red",
    }, 403)
  }

  // Clear any open session before an email action so the assigned manager
  // explicitly signs in from scratch.
  if (url.searchParams.get("fresh") !== "1") {
    const returnTo = `${url.pathname}?token=${encodeURIComponent(token)}&fresh=1`
    return NextResponse.redirect(new URL(`/login?approval=1&callbackUrl=${encodeURIComponent(returnTo)}`, publicBaseUrl(req)), 303)
  }

  const session = await auth()
  const signedInEmail = session?.user?.email?.trim().toLowerCase()
  if (!signedInEmail) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Manager sign-in required" })
    return NextResponse.redirect(new URL("/login", req.url), 303)
  }
  if (signedInEmail !== verified.managerEmail || (request.requesterId && session?.user?.id === request.requesterId)) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "denied", details: "Signed-in identity cannot decide this request" })
    return htmlResponse({ title: "Not authorized", body: `<p>Sign in as the assigned ${approverLabel} to reject this request.</p>`, accent: "red" }, 403)
  }

  if (request.status !== "awaiting_approval") {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "denied", details: `Request already processed (current status: ${request.status})` })
    return htmlResponse({
      title: "Already processed",
      body: `<p>This request is no longer Awaiting Approval (current status: <strong>${escapeHtml(request.status)}</strong>). No change made.</p>`,
    }, 200)
  }

  logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "success", details: "Rejection link opened by assigned manager", opened: true })

  // Show the reason form — POST back to the same route
  const postUrl = `/api/requests/${encodeURIComponent(id)}/reject`
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>Reject Request</title>
<style>
  body{font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:48px 16px}
  .card{max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;box-shadow:0 4px 12px rgba(0,0,0,.04)}
  h1{font-size:18px;margin:0 0 6px;color:#ef4444}
  .subtitle{color:#64748b;font-size:13px;margin:0 0 20px}
  .req-box{background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 14px;margin-bottom:20px;font-size:13px;color:#991b1b}
  label{display:block;font-size:13px;font-weight:600;color:#374151;margin-bottom:6px}
  textarea{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font:14px inherit;resize:vertical;min-height:100px;outline:none}
  textarea:focus{border-color:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.1)}
  .hint{color:#9ca3af;font-size:12px;margin-top:4px}
  button{margin-top:16px;width:100%;padding:12px;background:#ef4444;color:#fff;font:600 14px inherit;border:none;border-radius:8px;cursor:pointer}
  button:hover{background:#dc2626}
</style></head>
<body><div class="card">
  <h1>Reject Request</h1>
  <p class="subtitle">Please provide a reason so the requester understands why this was rejected.</p>
  <div class="req-box"><strong>${escapeHtml(request.title)}</strong> &nbsp;·&nbsp; ${escapeHtml(request.id)}</div>
  <form method="POST" action="${escapeHtml(postUrl)}">
    <input type="hidden" name="token" value="${escapeHtml(token)}" />
    <label for="reason">Rejection Reason <span style="color:#ef4444">*</span></label>
    <textarea id="reason" name="reason" placeholder="Explain why this purchase request is being rejected..." required></textarea>
    <p class="hint">This will be added as a comment on the request and emailed to the requester.</p>
    <button type="submit">Confirm Rejection</button>
  </form>
</div></body></html>`

  return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } })
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params

  let token = ""
  let reason = ""
  const contentType = req.headers.get("content-type") ?? ""
  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const formData = await req.formData()
    token = (formData.get("token") as string) ?? ""
    reason = ((formData.get("reason") as string) ?? "").trim()
  } else {
    const body = await req.json().catch(() => ({}))
    token = body.token ?? ""
    reason = (body.reason ?? "").trim()
  }

  const verified = verifyApprovalToken(token, "reject")
  if (!verified.ok) {
    logApprovalAttempt({ req, requestId: id, action: "reject", outcome: "denied", details: `Invalid rejection token (${verified.reason})` })
    return htmlResponse({ title: "Link expired or invalid", body: `<p>This rejection link can't be used. (${verified.reason})</p>` }, 400)
  }
  if (verified.rid !== id) {
    logApprovalAttempt({ req, requestId: id, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Token request ID mismatch" })
    return htmlResponse({ title: "Link mismatch", body: `<p>This token doesn't match this request.</p>` }, 400)
  }
  if (!reason) {
    logApprovalAttempt({ req, requestId: id, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Rejection reason missing" })
    return htmlResponse({ title: "Reason required", body: `<p>Please go back and provide a rejection reason.</p>`, accent: "red" }, 400)
  }

  const all = requestStore.getAll()
  const request = all.find((r) => r.id === id)
  if (!request) {
    logApprovalAttempt({ req, requestId: id, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Request not found" })
    return htmlResponse({ title: "Request not found", body: `<p>The request could not be found.</p>` }, 404)
  }

  if (!requiresManagerApproval(request)) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Request is not eligible for manager approval" })
    return htmlResponse({ title: "Approval not required", body: `<p>This request does not require manager approval. No change made.</p>`, accent: "red" }, 403)
  }

  const currentManager = resolveRequestManagerEmail(request)
  const approverLabel = requestApproverLabel(request)
  if (!verified.managerEmail || !currentManager || currentManager !== verified.managerEmail) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Token manager does not match the request manager" })
    return htmlResponse({
      title: "Not authorized",
      body: `<p>Only the request's ${approverLabel} can use this link.</p>`,
      accent: "red",
    }, 403)
  }

  const session = await auth()
  const signedInEmail = session?.user?.email?.trim().toLowerCase()
  if (!signedInEmail) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: verified.managerEmail, outcome: "denied", details: "Manager sign-in required" })
    return NextResponse.redirect(new URL("/login", req.url), 303)
  }
  if (signedInEmail !== verified.managerEmail || (request.requesterId && session?.user?.id === request.requesterId)) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "denied", details: "Signed-in identity cannot decide this request" })
    return htmlResponse({ title: "Not authorized", body: `<p>Sign in as the assigned ${approverLabel} to reject this request.</p>`, accent: "red" }, 403)
  }

  if (request.status !== "awaiting_approval") {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "denied", details: `Request already processed (current status: ${request.status})` })
    return htmlResponse({
      title: "Already processed",
      body: `<p>This request is no longer Awaiting Approval (current status: <strong>${escapeHtml(request.status)}</strong>). No change made.</p>`,
    }, 200)
  }

  const now = new Date().toISOString()
  const managerName = resolveRequestManagerName(request) ?? verified.managerEmail
  const commentContent = `Rejected\nReason: ${reason}`

  const jobId = crypto.randomUUID()
  const updated = requestStore.transitionIfStatus(id, AWAITING_STATUSES, (current) => ({
    ...current,
    status: "cancelled" as const,
    updatedAt: now,
    statusHistory: [...(current.statusHistory ?? []), { status: "cancelled" as const, changedBy: signedInEmail, changedAt: now, comment: `Rejected by ${approverLabel}: ${reason}` }],
  }), record => makeDecisionEmail(record, jobId, "rejected", signedInEmail, managerName, reason),
  current => current.updatedAt === request.updatedAt && requiresManagerApproval(current) && resolveRequestManagerEmail(current) === signedInEmail)
  if (!updated) {
    logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "denied", details: "Concurrent decision already recorded" })
    return htmlResponse({ title: "Already processed", body: `<p>This request was already decided. No change made.</p>` }, 200)
  }
  logApprovalAttempt({ req, requestId: id, requestTitle: request.title, action: "reject", actorEmail: signedInEmail, outcome: "success", details: "Rejected by assigned manager" })

  commentsStore.addComment(request.id, {
    id: `CMT-REJECT-${Date.now()}`,
    content: commentContent,
    authorId: verified.managerEmail,
    author: { id: verified.managerEmail, name: managerName, email: verified.managerEmail },
    createdAt: now,
  })

  await deliverDecision(id, jobId).catch(error => console.error("[decision-email] Outcome remains queued", id, error))

  return htmlResponse({
    title: "Request rejected",
    body: `<p><strong>${escapeHtml(request.title)}</strong> (${escapeHtml(request.id)}) has been <strong>cancelled</strong>.</p>
           <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px 14px;font-size:13px;color:#991b1b;margin-top:12px;"><strong>Reason:</strong> ${escapeHtml(reason)}</div>
           <p style="color:#64748b;font-size:13px;margin-top:12px;">This reason has been added as a comment on the request. Outcome email delivery is tracked on the request.</p>`,
    accent: "red",
  })
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function htmlResponse(opts: { title: string; body: string; accent?: "emerald" | "red" }, status = 200) {
  const accentColor = opts.accent === "emerald" ? "#10b981" : opts.accent === "red" ? "#ef4444" : "#2563eb"
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(opts.title)}</title>
<style>
  body{font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:48px 16px}
  .card{max-width:520px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;box-shadow:0 4px 12px rgba(0,0,0,.04)}
  h1{font-size:18px;margin:0 0 12px;color:${accentColor}}
  p{margin:0 0 12px;line-height:1.55}
  strong{color:#0f172a}
</style></head>
<body><div class="card"><h1>${escapeHtml(opts.title)}</h1>${opts.body}</div></body></html>`
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } })
}
