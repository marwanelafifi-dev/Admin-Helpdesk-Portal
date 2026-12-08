import { randomUUID } from "crypto"
import type { EngineRequest } from "@/services/engineService"
import type { DecisionEmail, DecisionRecipient } from "./decisionEmailTypes"
import { sendRequestUpdateEmail } from "./emailService"
import { SmtpDeliveryError, type SmtpResult } from "./smtpDelivery"
import { requestStore } from "./requestStore"
import { requestEmailRecipients } from "./requestEmailRecipients"
import { requestApproverLabel, requestModuleLabel } from "./functionRegistry"
export { resolveRequestManagerEmail, resolveRequestManagerName } from "./requestManager"

export function makeDecisionEmail(request: EngineRequest, id: string, action: DecisionEmail["action"],
  manager: string, actor: string, reason?: string): DecisionEmail {
  const audience = requestEmailRecipients(request, "decision", manager)
  const recipients: DecisionRecipient[] = []
  for (const field of ["to", "cc"] as const) {
    for (const email of audience[field]) recipients.push({ email, field, attempts: 0, status: "pending" })
  }
  return { id, module: request.module, title: request.title, action, actor, manager, reason,
    summary: `The ${requestApproverLabel(request)} has ${action} the ${requestModuleLabel(request.module)} request.`,
    createdAt: request.updatedAt, recipients }
}

export type ManualRetry = { email: string; attempts: number; confirmUnconfirmed: boolean }
const minute = 60_000
const retryDelays = [15 * minute, 60 * minute]

export async function deliverDecision(requestId: string, jobId: string, manual?: ManualRetry) {
  const token = randomUUID()
  const now = Date.now()
  const job = requestStore.editDecision(requestId, jobId, (job, request) => {
    if (job.attemptId) {
      if (now < (job.leaseUntil ?? 0)) return false
      // A crash can occur after SMTP accepts a message but before the result is written.
      for (const r of job.recipients.filter(r => r.status === "sending")) {
        r.status = "unconfirmed"
        r.detail = "The previous send ended without a recorded result"
      }
      delete job.leaseUntil
      delete job.attemptId
      return true
    }
    if (!manual && job.retryAt && Date.parse(job.retryAt) > now) return false
    const eligible = request.module === job.module ? requestEmailRecipients(request, "decision") : { to: [], cc: [] }
    const allowed = new Set([...eligible.to, ...eligible.cc])
    let changed = false
    for (const r of job.recipients) {
      const selected = manual ? r.email === manual.email && r.attempts === manual.attempts &&
        (r.status === "temporary" || r.status === "failed" || (r.status === "unconfirmed" && manual.confirmUnconfirmed))
        : r.status === "pending" || r.status === "temporary"
      if (!selected) continue
      changed = true
      if (!allowed.has(r.email)) {
        r.status = "excluded"
        r.detail = "No longer eligible under the request's current routing rules"
        continue
      }
      r.status = "sending"
      r.attempts++
      delete r.detail
      job.leaseUntil = now + 15 * minute
      job.attemptId = token
      job.lastAttemptAt = new Date(now).toISOString()
    }
    return changed
  })
  if (!job || job.attemptId !== token) return false
  const targets = job.recipients.filter(r => r.status === "sending")
  // A queued pooled transport can outlive the initial lease.
  const heartbeat = setInterval(() => {
    try {
      requestStore.editDecision(requestId, jobId, stored => {
        if (stored.attemptId !== token) return false
        stored.leaseUntil = Date.now() + 15 * minute
        return true
      })
    } catch (error) { console.error("[decision-email] Could not extend claim", requestId, jobId, error) }
  }, 5 * minute)
  heartbeat.unref()
  let attempted = false
  let results: SmtpResult[]
  try {
    await sendRequestUpdateEmail({ to: targets.filter(r => r.field === "to").map(r => r.email),
      cc: targets.filter(r => r.field === "cc").map(r => r.email), updateType: "status",
      requestId, requestTitle: job.title, module: job.module, actorName: job.actor,
      decisionSummary: job.reason ? job.summary + " Reason: " + job.reason : job.summary,
      previousStatus: "awaiting_approval", newStatus: job.action === "approved" ? "in_progress" : "cancelled",
      onOutcomeAttempt: () => { attempted = true },
    })
    results = targets.map(r => ({ email: r.email, status: "accepted" }))
  } catch (error) {
    results = error instanceof SmtpDeliveryError ? error.results : targets.map(r => ({
      email: r.email, status: attempted ? "unconfirmed" : "temporary",
      detail: attempted ? "Mail server acceptance could not be confirmed" : "Check the owning portal's sender configuration",
    }))
  } finally { clearInterval(heartbeat) }
  requestStore.editDecision(requestId, jobId, stored => {
    if (stored.attemptId !== token) return false
    delete stored.leaseUntil
    delete stored.attemptId
    delete stored.retryAt
    for (const result of results) {
      const r = stored.recipients.find(r => r.email === result.email)!
      r.status = result.status
      r.detail = result.detail
      if (r.status === "temporary" && r.attempts > retryDelays.length) r.status = "failed"
    }
    const pending = stored.recipients.filter(r => r.status === "temporary")
    if (pending.length) stored.retryAt = new Date(Date.now() + retryDelays[Math.max(...pending.map(r => r.attempts)) - 1]).toISOString()
    return true
  })
  return true
}

export async function recoverDecisionEmails() {
  for (const requestId of requestStore.pendingDecisionRequests()) {
    for (const job of requestStore.decisionJobs(requestId)) {
      try { await deliverDecision(requestId, job.id) }
      catch (error) { console.error("[decision-email] Recovery failed", requestId, job.id, error) }
    }
  }
}

export function startDecisionEmailWorker() {
  const run = () => { void recoverDecisionEmails().catch(error => console.error("[decision-email] Recovery failed", error)) }
  run()
  setInterval(run, minute).unref()
}
