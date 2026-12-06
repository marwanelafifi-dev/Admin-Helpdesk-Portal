import fs from "fs"
import path from "path"
import { readRenewalStore } from "./contractRenewalStore"
import { canReceiveRenewalTest } from "./contractRenewalTest"
import { serverNotificationStore } from "./serverNotificationStore"
import { readUsers } from "./userStore"

// Browsers persist bell entries locally, including entries that have since
// been removed server-side. Keep their exact IDs across logins and restarts.
const file = path.join(process.cwd(), "data", "withdrawn-renewal-previews.json")
type Withdrawals = Record<string, string[]>

function readWithdrawals(): Withdrawals {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}
}

export function withdrawnRenewalIds(userId: string) {
  return readWithdrawals()[userId] ?? []
}

export function withdrawLegacyRenewalPreviews() {
  const previews = readRenewalStore().notifications.filter(
    notice => notice.channel === "email" && notice.status === "dry_run"
  )
  if (!previews.length) return

  const recipients = new Set(readUsers().filter(user =>
    user.email && !canReceiveRenewalTest(user.email)
  ).map(user => user.id))
  const prefixes = new Set(previews.map(notice => `renewal-${notice.cycleId}-${notice.stage}-`))
  const removed = serverNotificationStore.withdrawRenewalPreviews(notification => {
    if (!recipients.has(notification.userId)) return false
    return notification.id.endsWith(notification.userId) &&
      prefixes.has(notification.id.slice(0, -notification.userId.length))
  }, matches => {
    const withdrawn = readWithdrawals()
    for (const { userId, id } of matches) {
      const ids = withdrawn[userId] ??= []
      if (!ids.includes(id)) ids.push(id)
    }
    fs.writeFileSync(file + ".tmp", JSON.stringify(withdrawn), { mode: 0o600 })
    fs.renameSync(file + ".tmp", file)
  })
  console.info(`[contract-renewals] Withdrew ${removed} legacy dry-run bell alerts.`)
}
