import { NextRequest, NextResponse } from "next/server"
import { singleMailbox } from "@/lib/emailAudience"
import { auth } from "@/auth"
import { canAccessPath } from "@/lib/access"
import { sendPortalTestEmail } from "@/lib/emailService"

export const runtime = "nodejs"

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canAccessPath("/admin/notifications", session.user.permissions, session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const { functionId, config } = await req.json()
  if (config !== undefined) {
    return NextResponse.json({ message: "Refresh this page and test the saved portal settings." }, { status: 400 })
  }
  if (functionId !== "admin" && functionId !== "hr" && functionId !== "finance") {
    return NextResponse.json({ message: "Select a portal account." }, { status: 400 })
  }
  const recipient = singleMailbox(session.user.email)
  if (!recipient) return NextResponse.json({ message: "A valid account email is required." }, { status: 400 })
  try {
    await sendPortalTestEmail(functionId, recipient)
    return NextResponse.json({ message: "Mail server accepted the test email for " + recipient })
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Test delivery failed." }, { status: 502 })
  }
}
