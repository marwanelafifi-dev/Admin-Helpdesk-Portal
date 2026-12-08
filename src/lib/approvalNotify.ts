import type { EngineRequest } from "@/services/engineService"
import { sendRequestUpdateEmail } from "@/lib/emailService"
import { requestEmailRecipients } from "@/lib/requestEmailRecipients"
import { requestModuleLabel } from "@/lib/functionRegistry"
export { resolveRequestManagerEmail, resolveRequestManagerName } from "@/lib/requestManager"

/** Fan out a decision notification according to the owning function's email policy. */
export async function notifyDecision(params: {
  request: EngineRequest
  action: "approved" | "rejected"
  managerEmail?: string
  managerName?: string
  reason?: string
}): Promise<void> {
  const { to, cc } = requestEmailRecipients(params.request, "decision", params.managerEmail)
  if (!to.length) return

  const verbPast = params.action === "approved" ? "approved" : "rejected"
  const actorName = params.managerName ?? (params.managerEmail ? `Manager (${params.managerEmail})` : "Manager")
  const preview = params.reason
    ? `The Direct Manager has ${verbPast} the ${requestModuleLabel(params.request.module)} request. Reason: ${params.reason}`
    : `The Direct Manager has ${verbPast} the ${requestModuleLabel(params.request.module)} request.`

  try {
    await sendRequestUpdateEmail({
      to,
      cc,
      updateType: "status",
      requestId: params.request.id,
      requestTitle: params.request.title,
      module: params.request.module,
      actorName,
      preview,
      previousStatus: "awaiting_approval",
      newStatus: params.action === "approved" ? "in_progress" : "cancelled",
    })
  } catch (err) {
    console.error("[approvalNotify] Failed to fan-out decision email", err)
  }
}
