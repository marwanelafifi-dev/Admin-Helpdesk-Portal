import { auth } from "@/auth"
import { canAccessRequest } from "@/lib/requestAccess"
import { roleToFunctionId, MODULE_REGISTRY } from "@/lib/functionRegistry"
import { requestStore } from "@/lib/requestStore"
import { deliverDecision } from "@/lib/approvalNotify"
import { logServerAudit } from "@/lib/serverAuditLog"

type Context = { params: Promise<{ id: string }> }

async function operator(id: string) {
  const session = await auth()
  const viewer = session?.user
  if (!viewer) return
  const request = requestStore.get(id)
  if (!request || !canAccessRequest(viewer, id)) return
  if (viewer.role === "Full Access" || roleToFunctionId(viewer.role) === MODULE_REGISTRY[request.module]?.owner) return viewer
}

function report(id: string) {
  const module = requestStore.get(id)?.module
  return requestStore.decisionJobs(id).filter(job => job.module === module).map(({ id, action, recipients, lastAttemptAt, retryAt }) =>
    ({ id, action, recipients, lastAttemptAt, retryAt }))
}

export async function GET(_: Request, context: Context) {
  const { id } = await context.params
  if (!await operator(id)) return Response.json({ error: "Access denied" }, { status: 403 })
  return Response.json({ jobs: report(id) }, { headers: { "Cache-Control": "private, no-store" } })
}

export async function POST(req: Request, context: Context) {
  const { id } = await context.params
  const viewer = await operator(id)
  if (!viewer) return Response.json({ error: "Access denied" }, { status: 403 })
  if (!req.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 })
  const input = await req.json().catch(() => null)
  if (typeof input?.jobId !== "string" || typeof input?.email !== "string" || !Number.isInteger(input.attempts)) {
    return Response.json({ error: "Select a recorded delivery attempt." }, { status: 400 })
  }
  const sent = await deliverDecision(id, input.jobId, {
    email: input.email, attempts: input.attempts, confirmUnconfirmed: input.confirmUnconfirmed === true,
  })
  if (sent) logServerAudit({ action: "outcome_email_retry", category: "email", actor: viewer.name || "Portal operator",
    actorEmail: viewer.email || "", targetId: id, targetTitle: "Outcome email retry",
    details: "Requested retry for " + input.email + " on outcome " + input.jobId })
  return Response.json({ jobs: report(id) }, { status: sent ? 200 : 409 })
}
