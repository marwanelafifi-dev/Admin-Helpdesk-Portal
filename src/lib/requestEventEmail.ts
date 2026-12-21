import type { EngineRequest } from "@/services/engineService"
import type { StoredComment } from "./commentsStore"
import { commentsStore } from "./commentsStore"
import { requestStore } from "./requestStore"
import { requestEmailRecipients, requestNotificationRecipients } from "./requestEmailRecipients"
import { sendRequestUpdateEmail } from "./emailService"
import { notifyRequestSubmission } from "./requestSubmissionNotification"
import { functionForModule, requestDetailPathForModule, roleToFunctionId } from "./functionRegistry"
import { serverNotificationStore } from "./serverNotificationStore"
import { readUsers } from "./userStore"
import { visibleRequests } from "./requestAccess"
import { findRoleByName } from "./rolesStore"
import { getPermissionsForRole } from "./userRoles"
import { singleMailbox } from "./emailAudience"
import { REQUIRED_DOCUMENTS_INSTRUCTIONS, REQUIRED_DOCUMENTS_LABEL, REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"

type Actor = { id?: string | null; name?: string | null; email?: string | null }

async function deliver(requestId: string, send: () => Promise<void>) {
  try {
    await send()
    return true
  } catch (error) {
    // The mutation already committed. Returning an error here would invite a duplicate save.
    console.error("[request-email] Delivery failed for", requestId, error)
    return false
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
  const deliveries: Promise<unknown>[] = []
  let statusNotificationFailed = false
  if (previous.status !== saved.status && saved.status === REQUIRED_DOCUMENTS_STATUS && functionForModule(saved.module) === "finance") {
    const requesterEmail = singleMailbox(saved.requesterEmail)
    const requester = readUsers().find(user => user.active && (
      requesterEmail ? singleMailbox(user.email) === requesterEmail : user.id === saved.requesterId
    ))
    const notifiedInApp = await deliver(saved.id, async () => {
      if (requester) serverNotificationStore.addMany([{
        id: `documents-${saved.id}-${saved.statusHistory?.length ?? 0}-${saved.updatedAt}`,
        userId: requester.id,
        type: "required_documents",
        title: `Action required: ${REQUIRED_DOCUMENTS_LABEL} for ${saved.title}`,
        description: REQUIRED_DOCUMENTS_INSTRUCTIONS,
        requestId: saved.id,
        actionUrl: requestDetailPathForModule(saved.module, saved.id) + "?tab=comments",
        functionIds: ["finance"],
        createdAt: saved.updatedAt,
        read: false,
      }])
    })
    statusNotificationFailed = !notifiedInApp || (!requester && !requesterEmail)
    if (requesterEmail) {
      deliveries.push(deliver(saved.id, () => sendRequestUpdateEmail({
        ...common, to: [requesterEmail], updateType: "required_documents", preview: REQUIRED_DOCUMENTS_INSTRUCTIONS,
      })).then(sent => { if (!sent) statusNotificationFailed = true }))
    }
  } else if (previous.status !== saved.status) {
    try {
      const owner = functionForModule(saved.module)
      const recipients = requestNotificationRecipients(saved, "status")
      const audience = new Set([...recipients.to, ...recipients.cc])
      const candidates = readUsers().filter(user => user.active && user.id !== actor.id && (
        audience.has(user.email.trim().toLowerCase()) || roleToFunctionId(user.role) === owner || user.role === "Full Access"
      ))
      const roles = new Map(await Promise.all(Array.from(new Set(candidates.map(user => user.role)), async name => {
        const role = findRoleByName(name)
        const permissions = role?.permissions ?? await getPermissionsForRole(name)
        return [name, { permissions, readModules: role?.readModules, readAllModules: role?.readAllModules }] as const
      })))
      serverNotificationStore.addMany(candidates
        .filter(user => visibleRequests({ ...user, ...roles.get(user.role) }, [saved]).length > 0)
        .map(user => ({
          id: `status-${saved.id}-${saved.statusHistory?.length ?? 0}-${saved.updatedAt}`,
          userId: user.id,
          type: "status",
          title: `Request status updated: ${saved.title}`,
          description: `Status changed from ${previous.status === REQUIRED_DOCUMENTS_STATUS ? REQUIRED_DOCUMENTS_LABEL : previous.status.replaceAll("_", " ")} to ${saved.status.replaceAll("_", " ")}.`,
          requestId: saved.id,
          actionUrl: requestDetailPathForModule(saved.module, saved.id),
          functionIds: [owner],
          createdAt: saved.updatedAt,
          read: false,
        })))
    } catch (error) {
      console.error("[request-status] Portal notification failed", saved.id, error)
      statusNotificationFailed = true
    }
    deliveries.push(deliver(saved.id, () => sendRequestUpdateEmail({
      ...common, ...requestEmailRecipients(saved, "status"), updateType: "status",
      previousStatus: previous.status, newStatus: saved.status,
    })).then(sent => { if (!sent) statusNotificationFailed = true }))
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
  if (statusNotificationFailed) throw new Error("A status notification failed.")
}
