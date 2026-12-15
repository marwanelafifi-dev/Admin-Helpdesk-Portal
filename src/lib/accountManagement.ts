import { hasPermission, isSuperAdmin } from "@/lib/access"
import { roleToFunctionId } from "@/lib/functionRegistry"
import { findRoleByName, type StoredRole } from "@/lib/rolesStore"
import { getCompanyFromEmail, type CompanyId } from "@/lib/userCompany"

type Actor = {
  email?: string | null
  role?: string | null
  permissions?: string[]
  readAllModules?: string[]
}

type RoleScope = Pick<StoredRole, "name" | "permissions" | "readModules" | "readAllModules" | "companyId">

export function isPlatformOwner(role?: string | null) {
  return isSuperAdmin(role ?? undefined)
}

export function isPlatformOwnerRoleName(name: string) {
  const normalized = name.trim().toLowerCase()
  return normalized === "full access" || normalized === "super_admin"
}

export function canDelegateRole(actor: Actor, role: RoleScope) {
  if (isPlatformOwner(actor.role)) return true
  const company = getCompanyFromEmail(actor.email)
  if (!company || company.id !== (role.companyId ?? "si_ware")) return false
  // These role names and permissions also grant authority through direct checks.
  if (isPlatformOwnerRoleName(role.name) || role.name.toLowerCase() === "admin" || roleToFunctionId(role.name)) return false
  if (role.permissions.some(permission => ["*", "manage_users", "manage_roles", "settings", "manage_backups", "restore_backups", "purge_data"].includes(permission) ||
      !hasPermission(actor.permissions, permission))) return false
  if (role.readAllModules?.some(module => !actor.readAllModules?.includes(module))) return false
  // Own-request module scopes only limit a requester's own visibility.
  return true
}

export function canAssignRole(actor: Actor, role: RoleScope, company: CompanyId) {
  return (role.companyId ?? "si_ware") === company && canDelegateRole(actor, role)
}

export function canManageAccount(actor: Actor, target: { email: string; role: string }) {
  if (isPlatformOwner(actor.role)) return true
  const role = findRoleByName(target.role)
  const company = getCompanyFromEmail(target.email)
  return Boolean(role && company && canAssignRole(actor, role, company.id))
}

export async function findDatabaseAccounts(emails: string[]) {
  if (!process.env.DATABASE_URL) return []
  const { prisma } = await import("@/lib/prisma")
  return prisma.user.findMany({
    where: { email: { in: emails, mode: "insensitive" } },
    select: { email: true, role: true },
  })
}
