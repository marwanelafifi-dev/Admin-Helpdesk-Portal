import { NextResponse } from "next/server"
import { canAccessRequest } from "@/lib/requestAccess"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { autoCreateHrLetterFromTravel } from "@/lib/hrLetterAutoCreate"
import { loadSettingsServer } from "@/lib/settingsServer"
import { canCreateHrTravelLetter } from "@/lib/hrTravelLetterPolicy"
import { hasPermission } from "@/lib/access"

export const runtime = "nodejs"

/**
 * POST /api/requests/:id/create-hr-letter
 *
 * Client-side counterpart to the auto-creation that also runs inside the
 * manager email-approval route. Called from updateStatus() whenever a Travel
 * request is moved to "in_progress" from the UI (e.g. an admin manually
 * changing the status dropdown, not just the one-click email link) so both
 * paths behave identically. Idempotent — autoCreateHrLetterFromTravel() is a
 * no-op if the Travel request already has a linked HR Letter.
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
  const isRequester = Boolean(session.user.email && session.user.email.toLowerCase() === request.requesterEmail?.toLowerCase())
  if (!isRequester && session.user.role !== "Full Access" && !hasPermission(session.user.permissions, "update_status")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  if (!canCreateHrTravelLetter(request)) {
    return NextResponse.json({ error: "The travel request must be in processing before creating its HR letter." }, { status: 409 })
  }

  const peopleTeam = loadSettingsServer().supportFunctionAvailability.people
  if (!peopleTeam.enabled) {
    return NextResponse.json({ error: peopleTeam.unavailableMessage || "People Team is currently unavailable." }, { status: 409 })
  }

  try {
    await autoCreateHrLetterFromTravel(request.id)
  } catch (err) {
    console.error("Failed to create HR Letter:", err)
    return NextResponse.json({ error: "Failed to create HR Letter" }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
