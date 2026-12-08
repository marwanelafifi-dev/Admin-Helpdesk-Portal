import { NextRequest, NextResponse } from "next/server"
import { sendRequestUpdateEmail } from "@/lib/emailService"
import { canAccessRequest } from "@/lib/requestAccess"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { hasRecordedApproval } from "@/lib/approvalRules"
import { commentsStore } from "@/lib/commentsStore"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { MODULE_REGISTRY } from "@/lib/functionRegistry"
import { requestEmailRecipients } from "@/lib/requestEmailRecipients"
import { notifyRequestSubmission } from "@/lib/requestSubmissionNotification"

type RequestUpdatePayload = {
  to?: string[]
  cc?: string[]
  updateType?: "status" | "comment" | "request_updated"
  notificationEvent?: "new_request"
  requestId?: string
  requestTitle?: string
  module?: string
  actorName?: string
  preview?: string
  previousStatus?: string
  newStatus?: string
  commentAttachments?: Array<{
    id?: string
    name?: string
    sizeBytes?: number
  }>
}

const MAX_COMMENT_EMAIL_ATTACHMENT_BYTES = 10 * 1024 * 1024
const MAX_COMMENT_EMAIL_TOTAL_BYTES = 20 * 1024 * 1024
function decodeCommentEmailAttachments(
  requestId: string,
  baseUrl: string,
  value: RequestUpdatePayload["commentAttachments"],
) {
  if (!Array.isArray(value)) return []

  let totalBytes = 0
  const attachments: Array<{ filename: string; content: Buffer; contentType: string; portalUrl?: string }> = []
  const storedAttachments = commentsStore
    .getComments(requestId)
    .flatMap((comment) => comment.attachments ?? [])

  for (const item of value) {
    if (!item?.id) continue
    const stored = storedAttachments.find((attachment) => attachment.id === item.id)
    if (!stored) continue
    const match = stored.url.match(/^data:([^;,]+)?;base64,([A-Za-z0-9+/=\s]+)$/)
    if (!match) continue

    const content = Buffer.from(match[2].replace(/\s/g, ""), "base64")
    if (!content.length || content.length > MAX_COMMENT_EMAIL_ATTACHMENT_BYTES) continue
    totalBytes += content.length
    if (totalBytes > MAX_COMMENT_EMAIL_TOTAL_BYTES) break

    attachments.push({
      filename: stored.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 160) || "comment-attachment",
      content,
      contentType: match[1] || "application/octet-stream",
      portalUrl: item.id
        ? `${baseUrl}/api/requests/${encodeURIComponent(requestId)}/comments/attachments/${encodeURIComponent(item.id)}/open`
        : undefined,
    })
  }
  return attachments
}

export async function POST(req: NextRequest) {
  // Called from the signed-in browser when request activity occurs.
  // A session is required to prevent unauthenticated SMTP abuse.
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = (await req.json()) as RequestUpdatePayload

    if (!body.requestId || !body.requestTitle || !body.module || !body.updateType) {
      return NextResponse.json(
        { error: "requestId, requestTitle, module, and updateType are required" },
        { status: 400 }
      )
    }

    const liveRequest = requestStore.get(body.requestId)
    if (!liveRequest || !MODULE_REGISTRY[liveRequest.module]?.owner) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 })
    }

    // Final server-side protection for old browser bundles and retry queues:
    // an approved request must never send a new "Awaiting Approval" status
    // email, even if a stale client tries to submit one after its status
    // update was rejected.
    if (body.updateType === "status" && body.newStatus === "awaiting_approval") {
      if (hasRecordedApproval(liveRequest)) {
        console.warn("[email] Blocked stale Awaiting Approval notification for approved request", {
          requestId: body.requestId,
        })
        return NextResponse.json({
          data: {
            sent: false,
            reason: "This request has already been approved and cannot return to Awaiting Approval.",
          },
        })
      }
    }

    const newRequest = body.updateType === "request_updated" && (
      body.notificationEvent === "new_request" || /^New .+ request submitted by /i.test(body.preview || "")
    )
    if (newRequest) {
      if (liveRequest.requesterId !== session.user.id && liveRequest.requesterEmail.toLowerCase() !== session.user.email?.toLowerCase()) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      await notifyRequestSubmission(liveRequest)
      return NextResponse.json({ data: { sent: true } })
    }

    let linkedLetterNotice = false
    if (!canAccessRequest(session.user, liveRequest.id)) {
      // HR can finish its linked letter without gaining general access to the Travel request.
      const letterId = liveRequest.payload?.linkedHrLetterRequestId
      if (liveRequest.module === "travel" && liveRequest.payload?.needsHrLetter === true &&
          body.updateType === "comment" && body.preview === "HR Letter is ready" && typeof letterId === "string") {
        const letter = requestStore.get(letterId)
        linkedLetterNotice = letter?.module === "hr_travel_letter" && letter.status === "completed" &&
          letter.payload?.linkedTravelRequestId === liveRequest.id && canAccessRequest(session.user, letterId)
      }
      if (!linkedLetterNotice) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const event = body.updateType === "request_updated" ? "assignment" : body.updateType
    if (!["assignment", "comment", "status"].includes(event)) {
      return NextResponse.json({ error: "Unknown request event" }, { status: 400 })
    }
    const { to: recipients, cc: ccRecipients } = requestEmailRecipients(liveRequest, event)
    if (!recipients.length) {
      return NextResponse.json({ data: { sent: false, reason: "No eligible recipients" } })
    }

    console.info("[email] Sending request update notification", {
      requestId: body.requestId,
      updateType: body.updateType,
      recipientCount: recipients.length,
    })

    const commentAttachments = body.updateType === "comment" && !linkedLetterNotice
      // Request URLs can reflect Docker's internal localhost origin. Email
      // recipients need the externally reachable portal hostname instead.
      ? decodeCommentEmailAttachments(body.requestId, publicBaseUrl(req).origin, body.commentAttachments)
      : []

    await sendRequestUpdateEmail({
      to: recipients,
      cc: ccRecipients.length > 0 ? ccRecipients : undefined,
      updateType: body.updateType,
      requestId: body.requestId,
      requestTitle: liveRequest.title,
      module: liveRequest.module,
      actorName: body.actorName,
      preview: body.preview,
      previousStatus: body.previousStatus,
      newStatus: body.newStatus,
      commentAttachments,
    })

    console.info("[email] Successfully sent request update notification", {
      requestId: body.requestId,
      updateType: body.updateType,
    })

    return NextResponse.json({ data: { sent: true } })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error"
    console.error("[email] Failed to send notification:", errorMessage, {
      error: error instanceof Error ? error.stack : error,
    })

    return NextResponse.json(
      {
        error: errorMessage,
        message: "Failed to send notification email. Check server logs for details.",
      },
      { status: 500 }
    )
  }
}
