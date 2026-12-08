import { NextRequest, NextResponse } from "next/server"
import { requestStore } from "@/lib/requestStore"
import { deliverFeedbackSurveyForRequest } from "@/lib/feedbackSurveyDelivery"
import { canAccessRequest } from "@/lib/requestAccess"
import { auth } from "@/auth"

export const runtime = "nodejs"

// Caller (the request detail page on status change to completed/delivered)
// posts requester + request info. We create the survey server-side here so
// it's persisted to disk before the email goes out, ensuring the recipient
// can actually open the link from any device.
export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const body = await req.json()
    const { requestId } = body

    if (!requestId || typeof requestId !== "string") return NextResponse.json({ error: "Missing request ID" }, { status: 400 })
    const request = requestStore.get(requestId)
    if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 })
    if (!canAccessRequest(session.user, request.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    if (!["completed", "delivered"].includes(request.status)) return NextResponse.json({ error: "Feedback is available only after completion" }, { status: 409 })
    if (!request.requesterEmail) return NextResponse.json({ error: "Request has no requester email" }, { status: 400 })
    const delivery = await deliverFeedbackSurveyForRequest(request)
    return NextResponse.json(
      { success: delivery.outcome !== "failed", delivery },
      { status: delivery.outcome === "failed" ? 502 : 200 },
    )
  } catch (error: any) {
    console.error("[feedback] Failed to send survey email:", error?.message)
    return NextResponse.json({ error: error?.message ?? "Failed to send" }, { status: 500 })
  }
}
