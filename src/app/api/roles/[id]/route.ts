import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { canManageRoles } from "@/lib/access"
import { findRoleById, findRoleByName, updateRole, deleteRole } from "@/lib/rolesStore"
import { logServerAudit } from "@/lib/serverAuditLog"
import { canDelegateRole, isPlatformOwnerRoleName } from "@/lib/accountManagement"
import { readUsers } from "@/lib/userStore"

const updateRoleSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  description: z.string().trim().optional(),
  permissions: z.array(z.string()).optional(),
  readModules: z.array(z.string()).optional(),
  readAllModules: z.array(z.string()).optional(),
})

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const { id } = await params

  if (!session?.user || !canManageRoles(session.user.role, session.user.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const payload = await request.json()
  const parsed = updateRoleSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role data", issues: parsed.error.flatten().fieldErrors }, { status: 400 })
  }

  const before = findRoleById(id)
  if (!before) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 })
  }
  const proposed = { ...before, ...parsed.data }
  const renamesRole = proposed.name !== before.name
  if (!canDelegateRole(session.user, before) || !canDelegateRole(session.user, proposed) ||
      (renamesRole && (isPlatformOwnerRoleName(before.name) || isPlatformOwnerRoleName(proposed.name)))) {
    return NextResponse.json({ error: "Cannot modify this role" }, { status: 403 })
  }
  if (renamesRole && readUsers().some(user => [before.name, proposed.name].some(name => name.toLowerCase() === user.role.toLowerCase()))) {
    return NextResponse.json({ error: "Cannot rename a role assigned to an account" }, { status: 409 })
  }

  if (parsed.data.name) {
    const existing = findRoleByName(parsed.data.name)
    if (existing && existing.id !== id) {
      return NextResponse.json({ error: "Role name already in use" }, { status: 409 })
    }
  }

  const updated = updateRole(id, {
    ...(parsed.data.name && { name: parsed.data.name }),
    ...(parsed.data.description !== undefined && { description: parsed.data.description || null }),
    ...(parsed.data.permissions !== undefined && { permissions: parsed.data.permissions }),
    ...(parsed.data.readModules !== undefined && { readModules: parsed.data.readModules }),
    ...(parsed.data.readAllModules !== undefined && { readAllModules: parsed.data.readAllModules }),
  })

  const changes: string[] = []
  if (parsed.data.name && parsed.data.name !== before.name) changes.push(`name: "${before.name}" → "${parsed.data.name}"`)
  if (parsed.data.permissions) {
    const added = parsed.data.permissions.filter((p) => !before.permissions.includes(p))
    const removed = before.permissions.filter((p) => !parsed.data.permissions!.includes(p))
    if (added.length > 0) changes.push(`+${added.length} permission(s) added`)
    if (removed.length > 0) changes.push(`−${removed.length} permission(s) removed`)
  }
  logServerAudit({
    actor: session?.user?.name ?? session?.user?.email ?? "Admin",
    actorEmail: session?.user?.email ?? "",
    action: "role_updated",
    targetId: id,
    targetTitle: before.name,
    details: changes.length > 0 ? changes.join("; ") : "Role updated",
    category: "role",
  })

  return NextResponse.json({ role: updated })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const { id } = await params

  if (!session?.user || !canManageRoles(session.user.role, session.user.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const roleToDelete = findRoleById(id)
  if (!roleToDelete) return NextResponse.json({ error: "Role not found" }, { status: 404 })
  if (isPlatformOwnerRoleName(roleToDelete.name) || !canDelegateRole(session.user, roleToDelete)) {
    return NextResponse.json({ error: "Cannot delete this role" }, { status: 403 })
  }
  if (readUsers().some(user => user.role.toLowerCase() === roleToDelete.name.toLowerCase())) {
    return NextResponse.json({ error: "Cannot delete a role assigned to an account" }, { status: 409 })
  }
  if (!deleteRole(id)) {
    return NextResponse.json({ error: "Role not found" }, { status: 404 })
  }

  logServerAudit({
    actor: session?.user?.name ?? session?.user?.email ?? "Admin",
    actorEmail: session?.user?.email ?? "",
    action: "role_deleted",
    targetId: id,
    targetTitle: roleToDelete?.name ?? id,
    details: `Role deleted: "${roleToDelete?.name ?? id}"`,
    category: "role",
  })

  return NextResponse.json({ success: true })
}
