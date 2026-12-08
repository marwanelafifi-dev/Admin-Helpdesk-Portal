import { NextRequest, NextResponse } from "next/server"
import { sendRequestUpdateEmail } from "@/lib/emailService"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { hasRecordedApproval } from "@/lib/approvalRules"
import { commentsStore } from "@/lib/commentsStore"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { functionForModule } from "@/lib/functionRegistry"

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
const ADMIN_HELPDESK_EMAIL = "adminhelpdesk@si-ware.com"
const FINANCE_AP_EMAIL = "ap@si-ware.com"

/**
 * Shared Administration and Finance mailboxes receive new-request and approval
 * workflow email, but are not recipients of request comments. Individual team
 * members retain their existing email behavior when explicitly addressed.
 */
function filterCommentMailboxRecipient(recipients: string[]): string[] {
  return recipients.filter((email) => ![
    ADMIN_HELPDESK_EMAIL,
    FINANCE_AP_EMAIL,
  ].includes(email.trim().toLowerCase()))
}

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

    // Final server-side protection for old browser bundles and retry queues:
    // an approved request must never send a new "Awaiting Approval" status
    // email, even if a stale client tries to submit one after its status
    // update was rejected.
    if (body.updateType === "status" && body.newStatus === "awaiting_approval") {
      const liveRequest = requestStore.getAll().find((request) => request.id === body.requestId)
      if (liveRequest && hasRecordedApproval(liveRequest)) {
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

    const liveRequest = requestStore.getAll().find(request => request.id === body.requestId)
    const module = liveRequest?.module || body.module
    const finance = functionForModule(module) === "finance"
    const newRequest = body.updateType === "request_updated" && (
      body.notificationEvent === "new_request" || /^New .+ request submitted by /i.test(body.preview || "")
    )
    const suppliedRecipients = finance && newRequest ? [FINANCE_AP_EMAIL] : Array.isArray(body.to) ? body.to.filter(Boolean) : []
    if (finance && body.updateType === "status") suppliedRecipients.push(FINANCE_AP_EMAIL)
    const suppliedCc = Array.isArray(body.cc) ? body.cc.filter(Boolean) : []
    const excludeCommentMailbox = body.updateType === "comment"
    const recipients = (excludeCommentMailbox
      ? filterCommentMailboxRecipient(suppliedRecipients)
      : suppliedRecipients).filter(email => !finance || email.trim().toLowerCase() !== ADMIN_HELPDESK_EMAIL)
    const ccRecipients = (excludeCommentMailbox
      ? filterCommentMailboxRecipient(suppliedCc)
      : suppliedCc).filter(email => !finance || (email.trim().toLowerCase() !== ADMIN_HELPDESK_EMAIL && !recipients.some(to => to.trim().toLowerCase() === email.trim().toLowerCase())))

    if (recipients.length === 0) {
      console.warn("[email] No eligible recipients for notification", {
        requestId: body.requestId,
        updateType: body.updateType,
        suppliedRecipientCount: suppliedRecipients.length,
        excludedCommentMailboxRecipients: excludeCommentMailbox
          ? suppliedRecipients.length - recipients.length + suppliedCc.length - ccRecipients.length
          : 0,
      })
      return NextResponse.json({ data: { sent: false, reason: "No eligible recipients" } })
    }

    console.info("[email] Sending request update notification", {
      requestId: body.requestId,
      updateType: body.updateType,
      recipientCount: recipients.length,
    })

    const commentAttachments = body.updateType === "comment"
      // Request URLs can reflect Docker's internal localhost origin. Email
      // recipients need the externally reachable portal hostname instead.
      ? decodeCommentEmailAttachments(body.requestId, publicBaseUrl(req).origin, body.commentAttachments)
      : []

    await sendRequestUpdateEmail({
      to: recipients,
      cc: ccRecipients.length > 0 ? ccRecipients : undefined,
      updateType: body.updateType,
      requestId: body.requestId,
      requestTitle: body.requestTitle,
      module,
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
