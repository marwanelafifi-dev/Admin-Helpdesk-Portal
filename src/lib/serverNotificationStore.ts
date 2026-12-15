import fs from "fs"
import path from "path"
import { functionsForLegacyRequestId, type FunctionId } from "@/lib/functionRegistry"

export interface ServerNotification {
  id: string
  userId: string
  type: string
  title: string
  description: string
  requestId?: string
  actionUrl?: string
  functionIds?: FunctionId[]
  createdAt: string
  read: boolean
  browser?: true
}

const STORE_PATH = path.join(process.cwd(), "data", "notifications.json")
const MAX_NOTIFICATIONS = 2000
const MAX_BROWSER_NOTIFICATIONS_PER_USER = 100

const notificationKey = (notification: ServerNotification) => JSON.stringify([notification.userId, notification.id])

function ensureStore() {
  const dir = path.dirname(STORE_PATH)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  if (!fs.existsSync(STORE_PATH)) fs.writeFileSync(STORE_PATH, JSON.stringify([]), "utf-8")
}

function readFromDisk(): ServerNotification[] {
  try {
    ensureStore()
    const raw = fs.readFileSync(STORE_PATH, "utf-8")
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeToDisk(data: ServerNotification[]) {
  ensureStore()
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8")
}

class ServerNotificationStore {
  withdrawRenewalPreviews(
    isPreview: (notification: ServerNotification) => boolean,
    recordWithdrawals: (notifications: ServerNotification[]) => void
  ) {
    const all = readFromDisk()
    const previews = all.filter(n => n.type === "contract_renewal" && isPreview(n))
    if (!previews.length) return 0
    // Persist the cache invalidations before removing the server copies.
    recordWithdrawals(previews)
    const ids = new Set(previews.map(n => n.id))
    writeToDisk(all.filter(n => !ids.has(n.id)))
    return previews.length
  }

  add(notification: ServerNotification): void {
    this.addMany([notification])
  }

  addMany(notifications: ServerNotification[]): void {
    const all = readFromDisk()
    const server = all.filter(notification => !notification.browser)
    const existing = new Set(server.map(notificationKey))
    const fresh = notifications.filter(notification => {
      const key = notificationKey(notification)
      if (existing.has(key)) return false
      existing.add(key)
      return true
    })
    if (fresh.length === 0) return
    const browser = all.filter(notification => notification.browser && !existing.has(notificationKey(notification)))
    writeToDisk([...fresh, ...server].slice(0, MAX_NOTIFICATIONS).concat(browser))
  }

  addFromBrowser(userId: string, notifications: ServerNotification[]): void {
    const all = readFromDisk()
    const existing = new Set(all.filter(notification => notification.userId === userId).map(notification => notification.id))
    const fresh = []
    for (const notification of notifications) {
      if (notification.userId !== userId || existing.has(notification.id)) continue
      existing.add(notification.id)
      fresh.push({ ...notification, browser: true as const })
    }
    if (!fresh.length) return
    let retained = 0
    writeToDisk([...fresh, ...all].filter(notification =>
      !notification.browser || notification.userId !== userId || ++retained <= MAX_BROWSER_NOTIFICATIONS_PER_USER))
  }

  getForUser(userId: string, since?: string, functionId?: FunctionId): ServerNotification[] {
    const all = readFromDisk()
    const filtered = all
      .filter((n) => n.userId === userId)
      .filter((n) => {
        if (!functionId) {
          if (n.type !== "announcement") return true
          const scopes = n.functionIds?.length ? n.functionIds : functionsForLegacyRequestId(n.requestId)
          return scopes.includes("admin")
        }
        if (n.type === "announcement" && functionId !== "admin") return false
        const scopes = n.functionIds?.length ? n.functionIds : functionsForLegacyRequestId(n.requestId)
        return scopes.includes(functionId)
      })
    if (since) {
      return filtered.filter((n) => n.createdAt > since)
    }
    return filtered
  }

  markRead(notificationId: string, userId: string): void {
    const all = readFromDisk()
    const updated = all.map((n) =>
      n.id === notificationId && n.userId === userId ? { ...n, read: true } : n
    )
    writeToDisk(updated)
  }

  markAllRead(userId: string, functionId?: FunctionId): void {
    const all = readFromDisk()
    const updated = all.map((n) =>
      n.userId === userId && (n.type !== "announcement" || !functionId || functionId === "admin") && (
        !functionId || (n.functionIds?.length ? n.functionIds : functionsForLegacyRequestId(n.requestId)).includes(functionId)
      ) ? { ...n, read: true } : n
    )
    writeToDisk(updated)
  }

  clear(userId?: string): void {
    if (userId) {
      writeToDisk(readFromDisk().filter((n) => n.userId !== userId))
    } else {
      writeToDisk([])
    }
  }

  /** Remove one function's notification scope without removing notifications shared with another function. */
  clearForFunction(functionId: FunctionId): number {
    const all = readFromDisk()
    let removed = 0
    const updated: ServerNotification[] = []
    for (const notification of all) {
      const scopes = notification.functionIds?.length
        ? notification.functionIds
        : functionsForLegacyRequestId(notification.requestId)
      if (!scopes.includes(functionId)) {
        updated.push(notification)
        continue
      }
      removed++
      const remainingScopes = scopes.filter((scope) => scope !== functionId)
      if (remainingScopes.length > 0) updated.push({ ...notification, functionIds: remainingScopes })
    }
    writeToDisk(updated)
    return removed
  }
}

export const serverNotificationStore = new ServerNotificationStore()
