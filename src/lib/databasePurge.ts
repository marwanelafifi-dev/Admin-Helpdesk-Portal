import { type NextRequest, NextResponse } from "next/server"
import { canManageDatabase, requestMetadata } from "@/lib/databaseAccess"
import { verifyDatabaseReauth } from "@/lib/databaseReauth"
import { logServerAudit } from "@/lib/serverAuditLog"

type PurgeActor = Parameters<typeof canManageDatabase>[0] & {
  id?: string | null
  email?: string | null
  name?: string | null
}

export function authorizeDatabaseMaintenance(request: NextRequest, actor: PurgeActor, target: string, operation: "purge" | "restore" = "purge") {
  const forbidden = !canManageDatabase(actor, operation)
  if (!forbidden && verifyDatabaseReauth(request, actor).valid) return null
  const reason = forbidden ? `${operation === "purge" ? "Purge" : "Restore"} permission is required.` : "Recent database reauthentication is required."
  logServerAudit({
    actor: actor.name ?? actor.email ?? "Portal user", actorEmail: actor.email ?? "",
    action: "access_denied", targetId: target, targetTitle: operation === "purge" ? "Purge portal data" : "Restore portal data",
    details: reason, category: "database", outcome: "denied", ...requestMetadata(request),
  })
  return NextResponse.json({ error: reason }, { status: forbidden ? 403 : 428 })
}
