import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { serverNotificationStore } from "@/lib/serverNotificationStore"
import { withdrawnRenewalIds } from "@/lib/renewalPreviewCleanup"
import { canAccessAdministrationSlaReminders, FUNCTION_IDS, type FunctionId } from "@/lib/functionRegistry"

export const runtime = "nodejs"

// GET /api/notifications/inapp?since=<iso>
// Returns notifications for the authenticated user, optionally only those
// created after `since` (for incremental polling).
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ data: [] }, { status: 401 })
  }

  const since = req.nextUrl.searchParams.get("since") ?? undefined
  const requestedFunction = req.nextUrl.searchParams.get("functionId")
  const functionId = FUNCTION_IDS.includes(requestedFunction as FunctionId)
    ? requestedFunction as FunctionId
    : undefined
  // Reminder records are durable so an Administration member can return to
  // them later. Re-check their current role on every read, however, so a
  // person who has since left the team cannot retain Administration SLA data.
  const notifications = serverNotificationStore
    .getForUser(session.user.id, since, functionId)
    .filter((notification) => notification.type !== "admin_sla_reminder" || (
      canAccessAdministrationSlaReminders(session.user.role, session.user.permissions ?? [])
      && notification.id.startsWith("ADM-SLA-WORKDAY")
    ))
  return NextResponse.json({ data: notifications, withdrawnIds: withdrawnRenewalIds(session.user.id) })
}

// POST /api/notifications/inapp
// Saves one or many notifications server-side (called from client after
// addNotification writes to localStorage, so both stores stay in sync).
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const body = await req.json()
    const items = Array.isArray(body) ? body : [body]
    // A browser may persist only its own notifications. Server-side actions
    // that notify other users write through serverNotificationStore directly.
    if (!items.every((item) => item && item.userId === session.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const withdrawn = new Set(withdrawnRenewalIds(session.user.id))
    serverNotificationStore.addMany(items.filter(item => !withdrawn.has(item.id)))
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 })
  }
}

// PATCH /api/notifications/inapp — mark one or all as read
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { notificationId, all, functionId: requestedFunction } = await req.json().catch(() => ({}))
  if (all) {
    const functionId = FUNCTION_IDS.includes(requestedFunction as FunctionId)
      ? requestedFunction as FunctionId
      : undefined
    serverNotificationStore.markAllRead(session.user.id, functionId)
  } else if (notificationId) {
    serverNotificationStore.markRead(notificationId, session.user.id)
  }
  return NextResponse.json({ ok: true })
}

/** DELETE /api/notifications/inapp?function=admin|hr|finance — Database admin control. */
export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const permissions = (session.user.permissions as string[] | undefined) ?? []
  const isAdmin = session.user.role === "Full Access" || permissions.includes("*") || permissions.includes("manage_users")
  if (!isAdmin) return NextResponse.json({ error: "Forbidden" }, { status: 403 })

  const requestedFunction = req.nextUrl.searchParams.get("function")
  if (requestedFunction && !FUNCTION_IDS.includes(requestedFunction as FunctionId)) {
    return NextResponse.json({ error: "Invalid function" }, { status: 400 })
  }
  const removed = requestedFunction
    ? serverNotificationStore.clearForFunction(requestedFunction as FunctionId)
    : (serverNotificationStore.clear(), 0)
  return NextResponse.json({ cleared: true, removed, function: requestedFunction ?? null })
}
