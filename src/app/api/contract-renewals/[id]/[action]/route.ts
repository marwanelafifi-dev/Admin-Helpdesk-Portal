import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { verifyApprovalToken } from "@/lib/approvalToken"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { readRenewalStore, recordRenewalDecision, recordRenewalTestDecision } from "@/lib/contractRenewalStore"
import { notifyRenewalOutcome } from "@/lib/contractRenewalService"
import { canReceiveRenewalTest } from "@/lib/contractRenewalTest"

export const runtime = "nodejs"
type Context = { params: Promise<{ id: string; action: string }> }
function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
}

function page(title: string, message: string, status = 200, form = "") {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} · People Team</title>
    <style>*{box-sizing:border-box}body{margin:0;background:#f4f7fa;color:#18283b;font:16px/1.55 system-ui,sans-serif}main{max-width:34rem;margin:8vh auto;padding:2rem;background:white;border:1px solid #d5dfe9;border-radius:12px}h1{font-size:1.5rem;line-height:1.2}label,textarea{display:block;width:100%}textarea{font:inherit;padding:.6rem;margin:.4rem 0;border:1px solid #768493;border-radius:6px}button{margin-top:1rem;padding:.7rem 1.2rem;background:#11567b;color:white;font:inherit;font-weight:600;border:0;border-radius:6px;cursor:pointer}@media(max-width:36rem){main{margin:1rem;padding:1.25rem}}</style>
    </head><body><main><img src="/siware-logo.png" width="110" alt="Si-Ware Systems"><h1>${escape(title)}</h1><p>${escape(message)}</p>${form}</main></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } })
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
  if (actor !== verified.managerEmail || (preview && !canReceiveRenewalTest(actor))) {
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
    const test = readRenewalStore().tests.find(t => t.id === id)
    if (!test) return page("Test replaced", "Open the latest test email for this employee.", 410)
    if (test.decision) return page("Test decision already recorded", `${test.employeeName} · ${test.decision === "renew" ? "Approved" : "Rejected"}${test.decisionComment ? " · " + test.decisionComment : ""}`)
    name = test.employeeName
  }
  if (!preview) {
    const store = readRenewalStore()
    const cycle = store.cycles.find(c => c.id === id)
    const employee = store.employees.find(e => e.email === cycle?.employeeEmail)
    if (!cycle || !employee?.isActive || !employee.renewalRequired || employee.managerEmail?.trim().toLowerCase() !== actor) {
      return page("Renewal unavailable", "This renewal is no longer assigned to your account.", 403)
    }
    if (cycle.decision) return page("Decision already recorded", `The renewal for ${employee.fullName} was ${cycle.decision === "renew" ? "approved" : "rejected"}.`)
    if (cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) || ["closed_renewed", "closed_not_renewed", "pending_google_update", "missed_before_portal"].includes(cycle.status)) {
      return page("Renewal closed", "Contact the People Team about the current contract.", 409)
    }
    name = employee.fullName
  }
  if (!submitted || (!approved && !reason) || reason.length > 2000) {
    const form = `<form method="post"><label for="reason">${approved ? "Approval comment (optional)" : "Reason for rejection"}</label><textarea id="reason" name="reason" rows="4" maxlength="2000" ${approved ? "" : "required"}>${escape(reason.slice(0, 2000))}</textarea><button>${label}</button></form>`
    return page(preview ? `Personal test · ${label}` : label, submitted ? "Use up to 2,000 characters. A rejection requires a reason." :
      `${name}. ${preview ? "Confirm to receive the sample HR outcome in your own inbox." : "Confirm your decision for the People Team."}`, submitted ? 400 : 200, form)
  }
  if (employeeTest && !recordRenewalTestDecision(id, approved ? "renew" : "not_renew", actor, reason)) {
    return page("Test unavailable", "Check the latest test status in Contract Renewals.", 409)
  }
  if (!preview) recordRenewalDecision(id, approved ? "renew" : "not_renew", actor, reason || undefined)
  const delivery = await notifyRenewalOutcome(id, name, actor, approved, reason || undefined)
  const notice = delivery === "sent" ? "The mail server accepted the outcome email." : delivery === "failed" ? "The outcome email failed." :
    delivery === "dry_run" ? "Dry-run mode is enabled. The email was recorded as a preview." : "The outcome email is queued."
  return page(preview ? "Personal test complete" : `Renewal ${approved ? "approved" : "rejected"}`,
    `${preview ? "This test leaves employee records unchanged." : "The decision is available in the People Team portal."} ${notice}`)
}

export const GET = handle
export const POST = handle
