import { NextResponse } from "next/server"

// Older browser bundles still call this route after saving. Only the server
// handling the actual mutation can dispatch request email.
export function POST() {
  return NextResponse.json({ data: { sent: false, reason: "Notifications are handled when the event is saved." } }, { status: 410 })
}
