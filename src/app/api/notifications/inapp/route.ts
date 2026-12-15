import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { serverNotificationStore } from "@/lib/serverNotificationStore"
import { withdrawnRenewalIds } from "@/lib/renewalPreviewCleanup"
import { canAccessAdministrationSlaReminders, FUNCTION_IDS, type FunctionId } from "@/lib/functionRegistry"
import { authorizeDatabaseMaintenance } from "@/lib/databasePurge"
import { logServerAudit } from "@/lib/serverAuditLog"

export const runtime = "nodejs"

const browserNotification = z.object({
  id: z.string().min(1).max(200),
  userId: z.string().min(1).max(200),
  type: z.string().min(1).max(80),
  title: z.string().min(1).max(240),
  description: z.string().max(2000),
  requestId: z.string().max(150).optional(),
  actionUrl: z.string().max(500).refine(value => value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")).optional(),
  functionIds: z.array(z.enum(FUNCTION_IDS)).max(FUNCTION_IDS.length).optional(),
  createdAt: z.string().datetime(),
  read: z.boolean(),
})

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
    const parsed = z.array(browserNotification).min(1).max(50).safeParse(Array.isArray(body) ? body : [body])
    if (!parsed.success) return NextResponse.json({ error: "Invalid notifications" }, { status: 400 })
    // A browser may persist only its own notifications. Server-side actions
    // that notify other users write through serverNotificationStore directly.
    if (!parsed.data.every((item) => item.userId === session.user.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const withdrawn = new Set(withdrawnRenewalIds(session.user.id))
    serverNotificationStore.addFromBrowser(session.user.id, parsed.data.filter(item => !withdrawn.has(item.id)))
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
  const requestedFunction = req.nextUrl.searchParams.get("function")
  if (requestedFunction !== null && !FUNCTION_IDS.includes(requestedFunction as FunctionId)) {
    return NextResponse.json({ error: "Invalid function" }, { status: 400 })
  }
  const denied = authorizeDatabaseMaintenance(req, session.user, requestedFunction ?? "notifications")
  if (denied) return denied
  const removed = requestedFunction
    ? serverNotificationStore.clearForFunction(requestedFunction as FunctionId)
    : (serverNotificationStore.clear(), 0)
  logServerAudit({
    actor: session.user.name ?? session.user.email ?? "Portal user", actorEmail: session.user.email ?? "",
    action: "database_clear", targetId: requestedFunction ?? "notifications", targetTitle: "Purge notifications",
    details: "Cleared in-app notifications.", category: "database", outcome: "success",
  })
  return NextResponse.json({ cleared: true, removed, function: requestedFunction ?? null })
}
