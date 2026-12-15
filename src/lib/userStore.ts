import fs from "fs"
import path from "path"
import { randomUUID } from "node:crypto"
import { getCompanyFromEmail, getDefaultRequesterRoleForEmail, type CompanyId } from "@/lib/userCompany"
import { roleToFunctionId, type FunctionId } from "@/lib/functionRegistry"

export type StoredUser = {
  id: string
  email: string
  name: string
  role: string
  image: string | null
  active: boolean
  createdAt: string
  provider: "google" | "credentials"
  companyId?: CompanyId
  companyName?: "Si-Ware Systems" | "BUCHI"
  department?: string
  passwordHash?: string
  sessionsRevokedAt?: number
  /**
   * If true, new requests owned by this user's function are auto-assigned to
   * this user. Each function can have one default assignee; the user's team
   * role identifies the function (Administration, People/HR, or Finance).
   */
  defaultAssignee?: boolean
  /** Credential users must change their temporary password before using the portal. */
  mustChangePassword?: boolean
  /** Version of the in-product journey manual the user has completed. */
  helpManualVersion?: number
  /** Completed first-request guides, keyed by request module. */
  helpModuleManualVersions?: Record<string, number>
  /** One-time Company Portal request onboarding guide version. */
  companyPortalFirstRequestGuideVersion?: number
}

export function publicUser({ passwordHash: _passwordHash, sessionsRevokedAt: _sessionsRevokedAt, ...user }: StoredUser): Omit<StoredUser, "passwordHash" | "sessionsRevokedAt"> {
  return user
}

const STORE_PATH = path.join(process.cwd(), "data", "users.json")
let cachedUsers: { modifiedAt: number; users: StoredUser[] } | null = null

function ensureStore() {
  const dir = path.dirname(STORE_PATH)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  if (!fs.existsSync(STORE_PATH)) {
    try {
      fs.writeFileSync(STORE_PATH, "[]\n", { flag: "wx", mode: 0o600 })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    }
  }
}

export function readUsers(): StoredUser[] {
  try {
    ensureStore()
    const modifiedAt = fs.statSync(STORE_PATH).mtimeMs
    if (cachedUsers?.modifiedAt === modifiedAt) return cachedUsers.users

    const users = JSON.parse(fs.readFileSync(STORE_PATH, "utf-8")) as StoredUser[]
    let changed = false
    for (const user of users) {
      if (["requester", "Requester"].includes(user.role)) {
        user.role = getDefaultRequesterRoleForEmail(user.email)
        changed = true
      }
      const company = getCompanyFromEmail(user.email)
      if (company && (user.companyId !== company.id || user.companyName !== company.name)) {
        user.companyId = company.id
        user.companyName = company.name
        changed = true
      }
    }
    if (changed) {
      writeUsers(users)
    } else {
      cachedUsers = { modifiedAt, users }
    }
    return users
  } catch {
    return []
  }
}

function writeUsers(users: StoredUser[]) {
  ensureStore()
  const staged = `${STORE_PATH}.${randomUUID()}.tmp`
  try {
    fs.writeFileSync(staged, JSON.stringify(users, null, 2), { flag: "wx", mode: 0o600 })
    fs.renameSync(staged, STORE_PATH)
  } catch (error) {
    cachedUsers = null
    throw error
  } finally {
    fs.rmSync(staged, { force: true })
  }
  try {
    cachedUsers = { modifiedAt: fs.statSync(STORE_PATH).mtimeMs, users }
  } catch {
    cachedUsers = null
  }
}

export function findUserByEmail(email: string): StoredUser | undefined {
  return readUsers().find((u) => u.email.toLowerCase() === email.toLowerCase())
}

export function findUserById(id: string): StoredUser | undefined {
  return readUsers().find((u) => u.id === id)
}

// First-time login: create user with requester role
// Returns existing user if already registered
export function upsertGoogleUser(email: string, name: string, image: string | null): StoredUser {
  const users = readUsers()
  const existing = users.find((u) => u.email.toLowerCase() === email.toLowerCase())
  if (existing) return existing

  const company = getCompanyFromEmail(email)
  const newUser: StoredUser = {
    id: `USR-${Date.now()}`,
    email: email.toLowerCase(),
    name,
    role: getDefaultRequesterRoleForEmail(email),
    image,
    active: true,
    createdAt: new Date().toISOString(),
    provider: "google",
    ...(company && { companyId: company.id, companyName: company.name }),
  }
  users.push(newUser)
  writeUsers(users)
  return newUser
}

export function updateUserRole(id: string, role: string): StoredUser | null {
  const users = readUsers()
  const idx = users.findIndex((u) => u.id === id)
  if (idx === -1) return null
  users[idx].role = role
  writeUsers(users)
  return users[idx]
}

export function updateUser(id: string, data: Partial<Omit<StoredUser, "id" | "createdAt">>): StoredUser | null {
  const users = readUsers()
  const idx = users.findIndex((u) => u.id === id)
  if (idx === -1) return null
  const roleChanged = data.role !== undefined && data.role !== users[idx].role
  const becomesInactive = data.active === false
  const revokeSessions = becomesInactive || roleChanged ||
    (data.email !== undefined && data.email !== users[idx].email) ||
    (data.passwordHash !== undefined && data.passwordHash !== users[idx].passwordHash) ||
    (data.mustChangePassword === true && users[idx].mustChangePassword !== true)
  users[idx] = {
    ...users[idx],
    ...data,
    ...(revokeSessions && { sessionsRevokedAt: Math.max(data.sessionsRevokedAt ?? Date.now() / 1000, users[idx].sessionsRevokedAt ?? 0) }),
    ...((roleChanged || becomesInactive) && { defaultAssignee: false }),
  }
  writeUsers(users)
  return users[idx]
}

/**
 * Mark a single user as the default assignee for one support function. Clears
 * the flag from other users in that function only, allowing Administration,
 * HR, and Finance to each keep an independent default. Pass `null` to clear
 * the selected function's default.
 */
export function setDefaultAssignee(id: string | null, functionId: FunctionId = "admin"): StoredUser | null {
  const users = readUsers()
  let next: StoredUser | null = null
  for (const u of users) {
    if (roleToFunctionId(u.role) !== functionId) continue
    if (id && u.id === id) {
      u.defaultAssignee = true
      next = u
    } else if (u.defaultAssignee) {
      u.defaultAssignee = false
    }
  }
  writeUsers(users)
  return next
}

export function getDefaultAssignee(functionId: FunctionId = "admin"): StoredUser | null {
  return readUsers().find((u) => u.active && roleToFunctionId(u.role) === functionId && u.defaultAssignee) ?? null
}

export function deleteUser(id: string): boolean {
  const users = readUsers()
  const filtered = users.filter((u) => u.id !== id)
  if (filtered.length === users.length) return false
  writeUsers(filtered)
  return true
}

export function createUser(data: Omit<StoredUser, "id" | "createdAt">): StoredUser {
  return createUsers([data])[0]
}

export function createUsers(entries: Array<Omit<StoredUser, "id" | "createdAt">>): StoredUser[] {
  const users = readUsers()
  const createdAt = new Date().toISOString()
  const created = entries.map(data => {
    const company = getCompanyFromEmail(data.email)
    return {
      ...data,
      id: `USR-${randomUUID()}`,
      createdAt,
      ...(company && { companyId: company.id, companyName: company.name }),
    }
  })
  writeUsers([...users, ...created])
  return created
}
