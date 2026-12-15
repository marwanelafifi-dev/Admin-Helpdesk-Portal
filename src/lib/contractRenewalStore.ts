import fs from "fs"
import path from "path"
import { renewalTestRecipient } from "./contractRenewalTest"
import { addDays, cycleDates, finalRenewalNoticesForManager, isInterruptedRenewalDelivery, isRenewalDecisionClosed, isTestEmailLog, resolveRenewalManager } from "./contractRenewals"
import { z } from "zod"
import type { RenewalAudit, RenewalCycle, RenewalEmployee, RenewalNotification, RenewalStore, RenewalSyncStatus } from "./contractRenewals"

const file = path.join(process.cwd(), "data", "contract-renewals.json")
const empty = (): RenewalStore => ({ inclusiveContractEnds: true, manualEmployees: [], tests: [], pausedEmployees: [], employees: [], cycles: [], notifications: [], audit: [], sync: { activeRequiredCount: 0, syncedCount: 0 } })
export function readRenewalStore(): RenewalStore {
  let contents: string
  try {
    contents = fs.readFileSync(file, "utf8")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return empty()
    throw new Error("Contract renewal data could not be read.", { cause: error })
  }
  try {
    const saved = JSON.parse(contents) as Partial<RenewalStore>
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw new Error("Invalid renewal data")
    const data = { ...empty(), ...saved }
    const lists = [data.manualEmployees, data.tests, data.pausedEmployees, data.employees, data.cycles, data.notifications, data.audit]
    if (lists.some(list => !Array.isArray(list)) || !data.sync || typeof data.sync !== "object" || Array.isArray(data.sync)) {
      throw new Error("Invalid renewal data")
    }
    if (!saved.inclusiveContractEnds) {
      // Older stores kept the anniversary as the exclusive boundary for each cycle.
      for (const cycle of data.cycles) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(cycle.contractEnd) && Number.isFinite(Date.parse(cycle.contractEnd))) {
          cycle.contractEnd = addDays(cycle.contractEnd, -1)
        }
      }
      data.inclusiveContractEnds = true
    }
    return data
  } catch (error) {
    throw new Error("Contract renewal data is invalid. Restore a verified copy before updating it.", { cause: error })
  }
}

export function recoverInterruptedRenewalDeliveries(isSending: (notice: RenewalNotification) => boolean) {
  const data = readRenewalStore()
  const now = Date.now()
  let changed = false
  for (const notice of data.notifications) {
    if (!isInterruptedRenewalDelivery(notice, now) || isSending(notice)) continue
    notice.status = "failed"
    notice.error = "Delivery was interrupted before the mail server response was recorded."
    delete notice.nextRetryAt
    changed = true
  }
  if (changed) write(data)
}
export function claimRenewalSlot(slot: string) {
  const data = readRenewalStore()
  if (data.sync.lastAutomaticSlot && data.sync.lastAutomaticSlot >= slot) return false
  data.sync.lastAutomaticSlot = slot
  write(data)
  return true
}

export function visibleRenewalHistory(store: RenewalStore, canTest: boolean) {
  const manualIds = new Set(store.manualEmployees.map(row => row.cycle.id))
  const tests = store.tests.filter(test => canTest || manualIds.has(test.cycleId))
  const testIds = new Set(tests.map(test => test.id))
  const notifications = store.notifications.filter(n => !n.cycleId.startsWith("preview-") || canTest || testIds.has(n.cycleId))
  return { tests, notifications }
}

export function clearTestEmailLogs(canTest: boolean) {
  const data = readRenewalStore()
  const removable = new Set(visibleRenewalHistory(data, canTest).notifications.filter(isTestEmailLog))
  if (removable.size) {
    data.notifications = data.notifications.filter(n => !removable.has(n))
    write(data)
  }
  return removable.size
}
function write(data: RenewalStore) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const tmp = file + "." + process.pid + ".tmp"
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: "utf8", mode: 0o600 })
  // Windows can briefly prevent replacement while another process scans the file.
  const retryDelay = new Int32Array(new SharedArrayBuffer(4))
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, file)
      return
    } catch (error) {
      const transient = ["EPERM", "EBUSY", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")
      if (process.platform !== "win32" || !transient || attempt >= 5) {
        try { fs.unlinkSync(tmp) } catch {}
        throw error
      }
      Atomics.wait(retryDelay, 0, 0, 5 * 2 ** attempt)
    }
  }
}

export function recordRenewalDecision(cycleId: string, decision: "renew" | "not_renew", actor: string, comment?: string, source: "hr" | "manager" = "hr") {
  const data = readRenewalStore()
  const cycle = data.cycles.find(item => item.id === cycleId)
  if (!cycle) throw new Error("Renewal cycle not found.")
  if (cycle.decision || ["closed_renewed", "closed_not_renewed", "pending_google_update", "missed_before_portal"].includes(cycle.status)) {
    throw new Error("This renewal is no longer awaiting a decision.")
  }
  if (source === "manager") {
    const employee = data.employees.find(item => item.email === cycle.employeeEmail)
    const managerEmail = resolveRenewalManager(employee?.managerEmail, data.employees)
    if (!employee?.isActive || !employee.renewalRequired || managerEmail !== actor ||
        cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) ||
        isRenewalDecisionClosed(cycle, finalRenewalNoticesForManager(cycle.id, data.notifications, managerEmail, data.employees))) return null
  }
  const at = new Date().toISOString()
  cycle.decision = decision
  cycle.decisionBy = actor
  cycle.decisionAt = at
  cycle.decisionComment = comment
  cycle.status = decision === "renew" ? "decided_renew" : "decided_not_renew"
  cycle.updatedAt = at
  data.audit.unshift({ id: crypto.randomUUID(), actor, action: `decision_${decision}`, targetEmail: cycle.employeeEmail, newValue: comment, at })
  data.audit = data.audit.slice(0, 5000)
  write(data)
  return cycle
}

const manualDetails = z.object({
  employeeId: z.string().trim().min(1).max(64), fullName: z.string().trim().min(1).max(160),
  department: z.string().trim().min(1).max(160), startDate: z.iso.date(),
  lastRenewalDate: z.iso.date().optional(),
})

export function addManualEmployee(input: unknown, actor: string) {
  const parsed = manualDetails.safeParse(input)
  if (!parsed.success) throw new Error("Enter an employee ID, name, department and valid contract dates.")
  const fields = parsed.data
  if (fields.lastRenewalDate && fields.lastRenewalDate < fields.startDate) throw new Error("Last renewal must be on or after the start date.")
  const data = readRenewalStore()
  const employees = [...data.employees, ...data.manualEmployees.map(row => row.employee)]
  if (employees.some(e => String(e.employeeId ?? "").toLowerCase() === fields.employeeId.toLowerCase())) throw new Error("This employee ID is already in use.")
  const id = crypto.randomUUID()
  const at = new Date().toISOString()
  const email = id + "@manual.invalid"
  const baseDate = fields.lastRenewalDate || fields.startDate
  const employee = { ...fields, email, managerEmail: renewalTestRecipient, isActive: true, renewalRequired: true, syncedAt: at }
  const cycle: RenewalCycle = { id, employeeEmail: email, baseDate, ...cycleDates(baseDate), createdAt: at, updatedAt: at, status: "scheduled" }
  data.manualEmployees.push({ employee, cycle })
  data.audit.unshift({ id: crypto.randomUUID(), actor, action: "manual_employee_added", targetEmail: email, newValue: fields.employeeId, at })
  write(data)
  return cycle
}

export function deleteManualRenewal(cycleId: string, actor: string, decisionId?: string) {
  const data = readRenewalStore()
  const row = data.manualEmployees.find(row => row.cycle.id === cycleId)
  if (!row) throw new Error("Only a manually added test employee can be deleted.")
  if (decisionId !== undefined && !data.tests.some(t => t.cycleId === cycleId && t.id === decisionId && t.decision)) {
    throw new Error("This test decision has changed. Refresh Decisions.")
  }
  data.tests = data.tests.filter(t => t.cycleId !== cycleId)
  if (decisionId === undefined) data.manualEmployees = data.manualEmployees.filter(item => item !== row)
  data.audit.unshift({ id: crypto.randomUUID(), actor, action: decisionId === undefined ? "manual_employee_deleted" : "manual_decision_deleted",
    targetEmail: row.employee.email, oldValue: decisionId ?? row.employee.employeeId, at: new Date().toISOString() })
  write(data)
}

export function startRenewalTest(cycleId: string) {
  const data = readRenewalStore()
  const row = data.manualEmployees.find(row => row.cycle.id === cycleId)
  if (!row || data.tests.some(t => t.cycleId === cycleId && t.decision)) return null
  const { cycle, employee } = row
  const test = { id: `preview-employee-${crypto.randomUUID()}`, cycleId, employeeName: employee.fullName }
  data.tests = [...data.tests.filter(t => t.cycleId !== cycleId), test]
  write(data)
  return { test, cycle, employee }
}

export function recordRenewalTestDecision(id: string, decision: "renew" | "not_renew", actor: string, comment: string) {
  const data = readRenewalStore()
  const test = data.tests.find(t => t.id === id)
  if (!test || test.decision) return false
  Object.assign(test, { decision, decisionBy: actor, decisionComment: comment, decisionAt: new Date().toISOString() })
  write(data)
  return true
}

export function completeRenewalTest(id: string, date: string, actor: string) {
  const data = readRenewalStore()
  const test = data.tests.find(t => t.id === id)
  const cycle = data.manualEmployees.find(row => row.cycle.id === test?.cycleId)?.cycle ?? data.cycles.find(c => c.id === test?.cycleId)
  if (!test || !cycle || test.decision !== "renew") throw new Error("An approved personal test is required.")
  const parsed = new Date(date + "T00:00:00Z")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date <= cycle.baseDate) {
    throw new Error("Enter a valid date after the previous renewal or start date.")
  }
  if (test.newRenewalDate) {
    if (test.newRenewalDate !== date) throw new Error("A different date was already saved for this test.")
    return test
  }
  Object.assign(test, { newRenewalDate: date, closedAt: new Date().toISOString(), closedBy: actor })
  write(data)
  return test
}

export function closeRejectedRenewal(id: string, action: string, date: string, actor: string, personal = false) {
  const data = readRenewalStore()
  const record = personal ? data.tests.find(t => t.id === id) : data.cycles.find(c => c.id === id)
  if (!record || record.decision !== "not_renew") throw new Error("A rejected renewal is required.")
  const parsed = new Date(date + "T00:00:00Z")
  if (!action.trim() || action.trim().length > 2000 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("Enter a final action of up to 2,000 characters and a valid effective date.")
  }
  if (record.closedAt) {
    if (record.closureAction !== action.trim() || record.closureDate !== date) throw new Error("This rejection has already been closed.")
    return record
  }
  const at = new Date().toISOString()
  Object.assign(record, { closureAction: action.trim(), closureDate: date, closedAt: at, closedBy: actor })
  if (!personal) {
    const cycle = record as RenewalCycle
    cycle.status = "closed_not_renewed"
    cycle.updatedAt = at
    data.audit.unshift({ id: crypto.randomUUID(), action: "rejection_closed", actor, targetEmail: cycle.employeeEmail, newValue: JSON.stringify({ action: action.trim(), date }), at })
  }
  write(data)
  return record
}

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

export function prepareSignedRenewal(id: string, date: string) {
  const data = readRenewalStore()
  const cycle = data.cycles.find(c => c.id === id)
  const employee = data.employees.find(e => e.email === cycle?.employeeEmail)
  if (!cycle || !employee || cycle.decision !== "renew") throw new Error("Manager approval is required.")
  const savedDate = cycle.newRenewalDate || cycle.pendingRenewalDate
  if (savedDate && savedDate !== date) throw new Error("A different renewal date has already been submitted.")
  if (data.cycles.some(c => c.id !== id && c.employeeEmail === employee.email && c.pendingRenewalDate)) {
    throw new Error("Complete the employee's pending renewal first.")
  }
  const parsed = new Date(date + "T00:00:00Z")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date <= cycle.baseDate || date < (employee.lastRenewalDate || "")) {
    throw new Error("Enter a valid date after the previous renewal or start date.")
  }
  const at = new Date().toISOString()
  if (cycle.googleWritebackStatus === "completed" && cycle.newRenewalDate === date) return cycle
  cycle.pendingRenewalDate = date
  cycle.updatedAt = at
  cycle.status = "pending_google_update"
  cycle.googleWritebackStatus = "pending"
  cycle.googleWritebackError = undefined
  write(data)
  return cycle
}

export function finishSignedRenewal(id: string, date: string, actor: string, error?: string) {
  const data = readRenewalStore()
  const cycle = data.cycles.find(c => c.id === id)
  const employee = data.employees.find(e => e.email === cycle?.employeeEmail)
  if (!cycle || !employee || cycle.decision !== "renew" || (cycle.pendingRenewalDate || cycle.newRenewalDate) !== date) throw new Error("The renewal has changed. Refresh and try again.")
  if (cycle.googleWritebackStatus === "completed" && cycle.newRenewalDate === date) return cycle
  if (error) {
    cycle.googleWritebackStatus = "failed"
    cycle.googleWritebackError = error
    write(data)
    return cycle
  }
  if (date < (employee.lastRenewalDate || "")) throw new Error("A newer renewal date is already recorded.")
  const at = new Date().toISOString()
  cycle.newRenewalDate = date
  cycle.pendingRenewalDate = undefined
  cycle.closedAt = at
  cycle.closedBy = actor
  cycle.updatedAt = at
  cycle.status = "closed_renewed"
  cycle.googleWritebackStatus = "completed"
  cycle.googleWritebackError = undefined
  employee.lastRenewalDate = date
  data.audit.unshift({ id: crypto.randomUUID(), action: "contract_signed_renewed", actor, targetEmail: employee.email, newValue: date, at })
  write(data)
  return cycle
}
export function replaceEmployees(employees: RenewalEmployee[], sync: Partial<RenewalSyncStatus>) {
  const data = readRenewalStore()
  const savedDates = new Map<string, string>()
  for (const cycle of data.cycles) {
    if (cycle.newRenewalDate && cycle.newRenewalDate > (savedDates.get(cycle.employeeEmail) || "")) {
      savedDates.set(cycle.employeeEmail, cycle.newRenewalDate)
    }
  }
  data.employees = employees.map(employee => {
    const saved = savedDates.get(employee.email)
    return saved && saved > (employee.lastRenewalDate || "") ? { ...employee, lastRenewalDate: saved } : employee
  })
  data.sync = { ...data.sync, ...sync }
  write(data)
  return data
}
export function saveCycle(cycle: RenewalCycle) { const data = readRenewalStore(); const index = data.cycles.findIndex((item) => item.id === cycle.id); if (index < 0) data.cycles.push(cycle); else data.cycles[index] = cycle; write(data); return cycle }
export function saveNotification(notification: RenewalNotification) {
  const data = readRenewalStore()
  const index = data.notifications.findIndex(item => item.id === notification.id)
  if (index < 0) data.notifications.push(notification)
  else data.notifications[index] = notification
  write(data)
  return notification
}
export function addRenewalAudit(entry: RenewalAudit) { const data = readRenewalStore(); data.audit.unshift(entry); data.audit = data.audit.slice(0, 5000); write(data) }
