import fs from "fs"
import path from "path"
import type { RenewalAudit, RenewalCycle, RenewalEmployee, RenewalNotification, RenewalStore, RenewalSyncStatus } from "./contractRenewals"

const file = path.join(process.cwd(), "data", "contract-renewals.json")
const empty = (): RenewalStore => ({ pausedEmployees: [], employees: [], cycles: [], notifications: [], audit: [], sync: { activeRequiredCount: 0, syncedCount: 0 } })
export function readRenewalStore(): RenewalStore { try { if (!fs.existsSync(file)) return empty(); const data = JSON.parse(fs.readFileSync(file, "utf8")); return { ...empty(), ...data } } catch { return empty() } }
function write(data: RenewalStore) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8") }

export function setRenewalPaused(email: string, paused: boolean, actor: string) {
  const data = readRenewalStore()
  if (!data.employees.some(employee => employee.email === email && employee.renewalRequired)) return false
  if (data.pausedEmployees.includes(email) === paused) return true

  data.pausedEmployees = paused ? [...data.pausedEmployees, email] : data.pausedEmployees.filter(item => item !== email)
  data.audit.unshift({
    id: crypto.randomUUID(), actor, targetEmail: email,
    action: paused ? "reminders_paused" : "reminders_resumed", at: new Date().toISOString(),
  })
  write(data)
  return true
}
export function replaceEmployees(employees: RenewalEmployee[], sync: Partial<RenewalSyncStatus>) { const data = readRenewalStore(); data.employees = employees; data.sync = { ...data.sync, ...sync }; write(data); return data }
export function saveCycle(cycle: RenewalCycle) { const data = readRenewalStore(); const index = data.cycles.findIndex((item) => item.id === cycle.id); if (index < 0) data.cycles.push(cycle); else data.cycles[index] = cycle; write(data); return cycle }
export function saveNotification(notification: RenewalNotification) { const data = readRenewalStore(); const index = data.notifications.findIndex((item) => item.cycleId === notification.cycleId && item.stage === notification.stage && item.channel === notification.channel); if (index < 0) data.notifications.push(notification); else data.notifications[index] = notification; write(data); return notification }
export function addRenewalAudit(entry: RenewalAudit) { const data = readRenewalStore(); data.audit.unshift(entry); data.audit = data.audit.slice(0, 5000); write(data) }
