import { NextResponse } from "next/server"
import { canAccessRequest } from "@/lib/requestAccess"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { requiresManagerApproval } from "@/lib/functionRegistry"
import { managerApprovalDate } from "@/lib/approvalRules"
import { deliverRequestApprovalEmail } from "@/lib/requestApprovalEmail"

export const runtime = "nodejs"

/**
 * POST /api/requests/:id/send-approval-email
 *
 * Sends the Approval email to the request's Direct Manager with signed
 * Approve/Reject buttons when an eligible request is awaiting approval.
 *
 * Server-side so we can:
 *   - resolve the manager's email via the shared company-data.json
 *   - sign the one-shot HMAC tokens using AUTH_SECRET (never exposed
 *     to the browser)
 *   - send the email via the pooled SMTP transporter
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id } = await params
  const request = requestStore.get(id)
  if (!request) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 })
  }
  if (!canAccessRequest(session.user, id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  if (!requiresManagerApproval(request)) {
    return NextResponse.json({ error: "This request does not require approval." }, { status: 400 })
  }
  if (request.status !== "awaiting_approval" || managerApprovalDate(request)) {
    return NextResponse.json({ error: "This request is not awaiting an approval decision." }, { status: 409 })
  }

  const result = await deliverRequestApprovalEmail(request, new URL(req.url).origin)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
