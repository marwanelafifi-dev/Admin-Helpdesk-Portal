import type { EngineRequest } from "@/services/engineService"
import { sendRequestUpdateEmail } from "./emailService"
import { functionForModule, requestDetailPathForModule, requestModuleLabel } from "./functionRegistry"
import { requestEmailRecipients, requestNotificationRecipients } from "./requestEmailRecipients"
import { serverNotificationStore } from "./serverNotificationStore"
import { readUsers } from "./userStore"

export async function notifyRequestSubmission(request: EngineRequest) {
  const { to, cc } = requestNotificationRecipients(request, "submission")
  const audience = new Set([...to, ...cc])
  const owner = functionForModule(request.module)
  const label = requestModuleLabel(request.module)
  const createdAt = new Date().toISOString()
  serverNotificationStore.addMany(readUsers()
    .filter(user => user.active && user.id !== request.requesterId && audience.has(user.email.trim().toLowerCase()))
    .map(user => ({
      id: `submission-${request.id}-${user.id}`, userId: user.id, type: "request_updated",
      title: `New ${label} request: ${request.title}`, description: `Submitted by ${request.requesterName}`,
      requestId: request.id, actionUrl: requestDetailPathForModule(request.module, request.id),
      functionIds: [owner], createdAt, read: false,
    })))
  await sendRequestUpdateEmail({
    ...requestEmailRecipients(request, "submission"), requestId: request.id, requestTitle: request.title, module: request.module,
    updateType: "request_updated", actorName: request.requesterName,
    preview: `New ${label} request submitted by ${request.requesterName}`,
  })
}
