import { NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { canManageUsers } from "@/lib/access"
import { findUserByEmail, findUserById, updateUser, deleteUser, publicUser } from "@/lib/userStore"
import { logServerAudit } from "@/lib/serverAuditLog"
import { canAssignRole, canManageAccount, findDatabaseAccounts, isPlatformOwner } from "@/lib/accountManagement"
import { findRoleByName } from "@/lib/rolesStore"
import { getCompanyFromEmail } from "@/lib/userCompany"

const updateUserSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  role: z.string().trim().min(1).optional(),
  department: z.string().trim().optional(),
  active: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
  // Avatar as a data URL or null to clear. Capped at ~2.7 MB encoded (~ 2 MB raw),
  // matching the client-side upload limit.
  image: z.union([z.string().max(3_000_000), z.null()]).optional(),
})

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { id } = await params

  // Any authenticated user can update their own display name. All other edits
  // (email, role, active, or editing someone else) require manage_users.
  const isSelf = session.user.id === id
  const isAdmin = canManageUsers(session.user.role, session.user.permissions)

  if (!isSelf && !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const payload = await request.json()
  const parsed = updateUserSchema.safeParse(payload)

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid user data", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    )
  }

  // Self-edit is limited to `name` only — block any attempt to escalate by
  // also passing role/email/active in the same request.
  const user = findUserById(id)
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const email = parsed.data.email?.toLowerCase() ?? user.email
  const changesEmail = email !== user.email
  const changesRole = parsed.data.role !== undefined && parsed.data.role !== user.role
  const changesAccount = changesEmail || changesRole ||
    (parsed.data.active !== undefined && parsed.data.active !== user.active) ||
    (parsed.data.mustChangePassword !== undefined && parsed.data.mustChangePassword !== Boolean(user.mustChangePassword))
  const owner = isPlatformOwner(session.user.role)
  if ((!isSelf || changesAccount) && (!isAdmin || !canManageAccount(session.user, user) || (isSelf && !owner))) {
    return NextResponse.json({ error: "Cannot modify this account" }, { status: 403 })
  }
  if (parsed.data.mustChangePassword === false && user.mustChangePassword && !owner) {
    return NextResponse.json({ error: "The user must change their temporary password" }, { status: 403 })
  }

  const role = changesEmail || changesRole ? findRoleByName(parsed.data.role ?? user.role) : undefined
  const company = getCompanyFromEmail(email)
  if ((changesEmail || changesRole) && (!role || !company || !canAssignRole(session.user, role, company.id))) {
    return NextResponse.json({ error: "Role and email must belong to the same authorized company" }, { status: 403 })
  }
  if (changesEmail || (!owner && !isSelf)) {
    try {
      const databaseUsers = await findDatabaseAccounts(changesEmail ? [user.email, email] : [user.email])
      if (databaseUsers.some(databaseUser => databaseUser.email.toLowerCase() === user.email.toLowerCase() &&
          (changesEmail || !canManageAccount(session.user, databaseUser)))) {
        return NextResponse.json({ error: "Cannot modify this database-backed identity" }, { status: 403 })
      }
      if (changesEmail && (databaseUsers.some(account => account.email.toLowerCase() === email) || findUserByEmail(email))) {
        return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 })
      }
    } catch {
      return NextResponse.json({ error: "Cannot verify the account identity" }, { status: 503 })
    }
  }

  const current = findUserById(id)
  if (!current || current.email !== user.email || current.role !== user.role ||
      ((!isSelf || changesAccount) && !canManageAccount(session.user, current))) {
    return NextResponse.json({ error: "The account changed. Reload it and try again." }, { status: 409 })
  }
  if (role && company) {
    const currentRole = findRoleByName(role.name)
    if (!currentRole || !canAssignRole(session.user, currentRole, company.id)) {
      return NextResponse.json({ error: "The selected role changed. Reload it and try again." }, { status: 409 })
    }
  }

  const updated = updateUser(id, {
    ...(parsed.data.name && { name: parsed.data.name }),
    ...(parsed.data.image !== undefined && { image: parsed.data.image }),
    ...(isAdmin && changesEmail && { email }),
    ...(isAdmin && changesRole && role && { role: role.name }),
    ...(isAdmin && parsed.data.active !== undefined && { active: parsed.data.active }),
    ...(isAdmin && user.provider === "credentials" && parsed.data.mustChangePassword !== undefined && { mustChangePassword: parsed.data.mustChangePassword }),
  })

  // Log role change separately for clarity in audit trail
  if (isAdmin && parsed.data.role && parsed.data.role !== user.role) {
    logServerAudit({
      actor: session?.user?.name ?? session?.user?.email ?? "Admin",
      actorEmail: session?.user?.email ?? "",
      action: "user_role_changed",
      targetId: user.email,
      targetTitle: user.name,
      details: `Role changed from "${user.role}" → "${parsed.data.role}"`,
      category: "user",
    })
  } else if (isAdmin || parsed.data.name) {
    const changes: string[] = []
    if (parsed.data.name && parsed.data.name !== user.name) changes.push(`name: "${user.name}" → "${parsed.data.name}"`)
    if (isAdmin && parsed.data.email && parsed.data.email !== user.email) changes.push(`email: "${user.email}" → "${parsed.data.email}"`)
    if (isAdmin && parsed.data.active !== undefined && parsed.data.active !== user.active) changes.push(`status: ${user.active ? "Active" : "Inactive"} → ${parsed.data.active ? "Active" : "Inactive"}`)
    if (changes.length > 0) {
      logServerAudit({
        actor: session?.user?.name ?? session?.user?.email ?? "Admin",
        actorEmail: session?.user?.email ?? "",
        action: "user_updated",
        targetId: user.email,
        targetTitle: user.name,
        details: changes.join("; "),
        category: "user",
      })
    }
  }

  if (!updated) return NextResponse.json({ error: "User not found" }, { status: 404 })
  return NextResponse.json({ user: publicUser(updated) })
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const { id } = await params

  if (!session?.user || !canManageUsers(session.user.role, session.user.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const userToDelete = findUserById(id)
  if (!userToDelete) return NextResponse.json({ error: "User not found" }, { status: 404 })
  if (id === session.user.id || !canManageAccount(session.user, userToDelete)) {
    return NextResponse.json({ error: "Cannot delete this account" }, { status: 403 })
  }
  try {
    if ((await findDatabaseAccounts([userToDelete.email])).length) {
      return NextResponse.json({ error: "Cannot delete a database-backed identity here" }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ error: "Cannot verify the account identity" }, { status: 503 })
  }
  const current = findUserById(id)
  if (!current || current.email !== userToDelete.email || current.role !== userToDelete.role || !canManageAccount(session.user, current)) {
    return NextResponse.json({ error: "The account changed. Reload it and try again." }, { status: 409 })
  }
  const success = deleteUser(id)
  if (!success) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  logServerAudit({
    actor: session?.user?.name ?? session?.user?.email ?? "Admin",
    actorEmail: session?.user?.email ?? "",
    action: "user_deleted",
    targetId: userToDelete?.email ?? id,
    targetTitle: userToDelete?.name ?? id,
    details: `User deleted: ${userToDelete?.name ?? id} <${userToDelete?.email ?? ""}>`,
    category: "user",
  })

  return NextResponse.json({ success: true })
}
