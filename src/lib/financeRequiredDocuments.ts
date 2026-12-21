import type { StoredComment } from "./commentsStore"
import { singleMailbox } from "./emailAudience"
import { functionForModule } from "./functionRegistry"
import { requestStore } from "./requestStore"
import { REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"

const RESUMABLE_STATUSES = new Set(["new", "awaiting_approval", "in_progress", "on_hold"])

export function resumeFinanceOnRequesterAttachment(requestId: string, comment: StoredComment) {
  if (!comment.attachments?.some(file => file.sizeBytes > 0)) return null
  const authorEmail = singleMailbox(comment.author?.email)
  const now = new Date().toISOString()
  return requestStore.transitionIfStatus(requestId, [REQUIRED_DOCUMENTS_STATUS], current => {
    const history = current.statusHistory ?? []
    const previous = history.at(-1)?.previousStatus ?? history.at(-2)?.status
    const status = previous && RESUMABLE_STATUSES.has(previous) ? previous : "in_progress"
    return {
      ...current, status, updatedAt: now,
      statusHistory: [...history, {
        status, changedAt: now, changedBy: comment.author?.name || authorEmail || "Requester",
        comment: "Requester attached documents in Comments.", sourceCommentId: comment.id,
      }],
    }
  }, undefined, current => {
    if (functionForModule(current.module) !== "finance") return false
    const requesterEmail = singleMailbox(current.requesterEmail)
    if (requesterEmail ? requesterEmail !== authorEmail : current.requesterId !== comment.authorId) return false
    const history = current.statusHistory ?? []
    const paused = history.at(-1)
    const pausedAt = paused?.status === REQUIRED_DOCUMENTS_STATUS ? paused.changedAt : current.updatedAt
    return Date.parse(comment.createdAt) >= Date.parse(pausedAt) && !history.some(entry => entry.sourceCommentId === comment.id)
  })
}
