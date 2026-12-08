import type { EngineRequest } from "@/services/engineService"
import type { StoredComment } from "./commentsStore"
import { commentsStore } from "./commentsStore"
import { requestStore } from "./requestStore"
import { requestEmailRecipients } from "./requestEmailRecipients"
import { sendRequestUpdateEmail } from "./emailService"
import { notifyRequestSubmission } from "./requestSubmissionNotification"

type Actor = { id?: string | null; name?: string | null; email?: string | null }

async function deliver(requestId: string, send: () => Promise<void>) {
  try {
    await send()
  } catch (error) {
    // The mutation already committed. Returning an error here would invite a duplicate save.
    console.error("[request-email] Delivery failed for", requestId, error)
  }
}

export async function notifySavedComment(request: EngineRequest, comment: StoredComment, origin: string) {
  const { to, cc } = requestEmailRecipients(request, "comment")
  const attachments: NonNullable<Parameters<typeof sendRequestUpdateEmail>[0]["commentAttachments"]> = []
  let total = 0
  for (const file of comment.attachments ?? []) {
    const match = file.url.match(/^data:([^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/)
    if (!match || file.sizeBytes > 10 * 1024 * 1024) continue
    const content = Buffer.from(match[2], "base64")
    if (!content.length || content.length > 10 * 1024 * 1024 || total + content.length > 20 * 1024 * 1024) continue
    total += content.length
    attachments.push({
      filename: file.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 160) || "comment-attachment",
      content, contentType: match[1] || "application/octet-stream",
      portalUrl: origin + "/api/requests/" + encodeURIComponent(request.id) + "/comments/attachments/" + encodeURIComponent(file.id) + "/open",
    })
  }
  await deliver(request.id, () => sendRequestUpdateEmail({
    to, cc, updateType: "comment", requestId: request.id, requestTitle: request.title,
    module: request.module, actorName: comment.author?.name, preview: comment.content || "Attachment added.",
    commentAttachments: attachments,
  }))
}

export async function notifySavedRequest(previous: EngineRequest | undefined, saved: EngineRequest, actor: Actor, origin: string) {
  if (saved.status === "draft") return
  if (!previous || previous.status === "draft") {
    await deliver(saved.id, () => notifyRequestSubmission(saved))
    return
  }
  const actorName = saved.statusHistory?.at(-1)?.changedBy || actor.name || actor.email || "Portal user"
  const common = { requestId: saved.id, requestTitle: saved.title, module: saved.module, actorName }
  const deliveries: Promise<void>[] = []
  if (previous.status !== saved.status) {
    deliveries.push(deliver(saved.id, () => sendRequestUpdateEmail({
      ...common, ...requestEmailRecipients(saved, "status"), updateType: "status",
      previousStatus: previous.status, newStatus: saved.status,
    })))
    if (saved.module === "hr_travel_letter" && saved.status === "completed") {
      const parentId = saved.payload?.linkedTravelRequestId
      const parent = typeof parentId === "string" ? requestStore.get(parentId) : undefined
      if (parent?.module === "travel" && parent.payload?.needsHrLetter === true && parent.payload.linkedHrLetterRequestId === saved.id) {
        const authorId = actor.id || "system"
        const comment = commentsStore.addComment(parent.id, {
          id: "CMT-" + crypto.randomUUID(), content: "HR Letter is ready. Please contact the People Team to collect your business trip letter.",
          authorId, author: { id: authorId, name: actorName, email: actor.email || "" }, createdAt: new Date().toISOString(),
        })
        deliveries.push(notifySavedComment(parent, comment, origin))
      }
    }
  }
  if (saved.lastAssignment && saved.assignedToId && saved.assignedToId !== previous.assignedToId && saved.assignedToId !== actor.id &&
      saved.assignedToEmail?.toLowerCase() !== actor.email?.toLowerCase()) {
    const assignmentActor = saved.lastAssignment.actorName
    deliveries.push(deliver(saved.id, () => sendRequestUpdateEmail({
      ...common, ...requestEmailRecipients(saved, "assignment"), updateType: "assignment", actorName: assignmentActor,
      preview: assignmentActor + " assigned this request to " + (saved.assignedToName || saved.assignedToEmail) + ".",
    })))
  }
  await Promise.all(deliveries)
}
