import { type NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { canManageDatabase } from "@/lib/databaseAccess"
import { deletedRequestStore } from "@/lib/deletedRequestStore"
import { visibleRequests } from "@/lib/requestAccess"
import { authorizeDatabaseMaintenance } from "@/lib/databasePurge"
import { logServerAudit } from "@/lib/serverAuditLog"

export const runtime = "nodejs"

export async function GET() {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (!canManageDatabase(session.user, "view")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const entries = deletedRequestStore.getAll()
  const visible = new Set(visibleRequests(session.user, entries.map(entry => entry.request)).map(request => request.id))
  return NextResponse.json({ data: entries.filter(entry => visible.has(entry.request.id)) })
}

export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const denied = authorizeDatabaseMaintenance(req, session.user, "request-recycle-bin")
  if (denied) return denied

  const id = new URL(req.url).searchParams.get("id")
  const entries = deletedRequestStore.getAll().filter(entry => id === null || entry.request.id === id)
  const visible = new Set(visibleRequests(session.user, entries.map(entry => entry.request)).map(request => request.id))
  if (id !== null && !visible.has(id)) {
    return NextResponse.json({ error: "Deleted request not found" }, { status: 404 })
  }
  const removed = deletedRequestStore.removeMany(visible)
  logServerAudit({
    actor: session.user.name ?? session.user.email ?? "Portal user", actorEmail: session.user.email ?? "",
    action: "database_clear", targetId: id ?? "request-recycle-bin", targetTitle: "Purge deleted requests",
    details: `Purged ${removed} deleted request(s).`, category: "database", outcome: "success",
  })
  return NextResponse.json({ success: true, removed })
}
