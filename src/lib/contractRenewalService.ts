import { cycleDates, dueStage, renewalConfig, todayCairo, type RenewalCycle, type RenewalEmployee } from "./contractRenewals"
import { addRenewalAudit, readRenewalStore, replaceEmployees, saveCycle, saveNotification } from "./contractRenewalStore"
import { listDirectoryUsers } from "./googleDirectory"
import { readUsers } from "./userStore"
import { serverNotificationStore } from "./serverNotificationStore"
import { sendContractRenewalEmail } from "./emailService"

const id = () => crypto.randomUUID()
function asDate(value: unknown) { return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined }
function normalizeGoogleUser(user: any): RenewalEmployee {
  const schema = process.env.GOOGLE_SCHEMA_NAME || "Organization_Info"; const custom = user.customSchemas?.[schema] ?? {}; const primary = (user.organizations ?? []).find((item: any) => item.primary) ?? {}
  const external = (user.externalIds ?? []).find((item: any) => item.type === "organization")?.value
  const manager = (user.relations ?? []).find((item: any) => item.type === "manager")?.value
  return { email: String(user.primaryEmail ?? "").toLowerCase(), fullName: user.name?.fullName ?? user.primaryEmail ?? "Unknown", employeeId: external, title: primary.title, employeeType: primary.description, department: primary.department, orgUnit: user.orgUnitPath, managerEmail: manager?.toLowerCase(), startDate: asDate(custom[process.env.GOOGLE_FIELD_START_DATE || "Start_Date"]), lastRenewalDate: asDate(custom[process.env.GOOGLE_FIELD_LAST_RENEWAL || "Last_Renewal_Date"]), renewalRequired: custom[process.env.GOOGLE_FIELD_RENEWAL_REQUIRED || "Contract_Renewal_Required"] === true || custom[process.env.GOOGLE_FIELD_RENEWAL_REQUIRED || "Contract_Renewal_Required"] === "true", isActive: !user.suspended && !user.archived, syncedAt: new Date().toISOString() }
}
export async function syncContractRenewalEmployees() {
  const started = new Date().toISOString()
  try { const employees = (await listDirectoryUsers()).map(normalizeGoogleUser).filter((employee) => Boolean(employee.email)); const required = employees.filter((employee) => employee.renewalRequired && employee.isActive); replaceEmployees(employees, { lastRunAt: started, lastSuccessAt: new Date().toISOString(), lastError: undefined, syncedCount: employees.length, activeRequiredCount: required.length }); refreshRenewalCycles(); return { synced: employees.length, required: required.length } }
  catch (error) { replaceEmployees(readRenewalStore().employees, { lastRunAt: started, lastError: error instanceof Error ? error.message : "Directory sync failed" }); throw error }
}
export function refreshRenewalCycles(today = todayCairo()) {
  const store = readRenewalStore(); let created = 0
  for (const employee of store.employees.filter((item) => item.renewalRequired && item.isActive)) {
    const baseDate = employee.lastRenewalDate || employee.startDate; if (!baseDate) continue
    const existing = store.cycles.find((cycle) => cycle.employeeEmail === employee.email && cycle.baseDate === baseDate); if (existing) continue
    const dates = cycleDates(baseDate); const status = dates.contractEnd < today ? "missed_before_portal" : "scheduled"
    saveCycle({ id: id(), employeeEmail: employee.email, baseDate, ...dates, status, googleWritebackStatus: "not_needed", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); created++
  }
  return created
}
export async function runContractRenewalNotifications(today = todayCairo()) {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  if (weekday === 5 || weekday === 6) return 0
  const store = readRenewalStore(); const config = renewalConfig(); let processed = 0
  for (const cycle of store.cycles) {
    const employee = store.employees.find((item) => item.email === cycle.employeeEmail); const stage = dueStage(cycle, today)
    if (!employee?.isActive || !employee.renewalRequired || !stage || !employee.managerEmail) continue
    // A previous employee's SMTP send can yield while HR changes the next employee's setting.
    if (readRenewalStore().pausedEmployees.includes(employee.email)) continue
    const prior = store.notifications.find((notice) => notice.cycleId === cycle.id && notice.stage === stage && notice.channel === "email")
    if (prior && (prior.status !== "dry_run" || config.dryRun)) continue
    const to = config.redirectTo || employee.managerEmail; const record = { id: id(), cycleId: cycle.id, stage, to, cc: config.hrEmails, channel: "email" as const, status: config.dryRun ? "dry_run" as const : "pending" as const }
    if (config.dryRun) {
      saveNotification({ ...record, status: "dry_run", sentAt: new Date().toISOString() })
      processed++
      continue
    }
    try {
      await sendContractRenewalEmail({ to, cc: config.hrEmails, employeeName: employee.fullName, employeeId: employee.employeeId, title: employee.title, department: employee.department, startDate: employee.startDate, lastRenewalDate: employee.lastRenewalDate, contractEnd: cycle.contractEnd, daysRemaining: Math.max(0, Math.round((Date.parse(`${cycle.contractEnd}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)), noticeLabel: stage.replace("_", " "), cycleId: cycle.id })
      saveNotification({ ...record, status: "sent", sentAt: new Date().toISOString() })
    } catch (error) { saveNotification({ ...record, status: "failed", error: error instanceof Error ? error.message : "Email delivery failed" }); continue }
    saveNotification({ ...record, id: id(), channel: "in_app", status: "sent", sentAt: new Date().toISOString() })
    for (const user of readUsers().filter((user) => user.active && (user.email.toLowerCase() === employee.managerEmail || user.role.startsWith("People Team") || user.role === "Full Access"))) serverNotificationStore.add({ id: `renewal-live-${cycle.id}-${stage}-${user.id}`, userId: user.id, type: "contract_renewal", title: `Contract renewal decision: ${employee.fullName}`, description: `A ${stage.replace("_", " ")} is due for ${employee.fullName}.`, actionUrl: `/departments/hr/contract-renewals/${cycle.id}`, functionIds: ["hr"], createdAt: new Date().toISOString(), read: false })
    cycle.status = stage === "notice_1" ? "notice_1_sent" : stage === "notice_2" ? "notice_2_sent" : "notice_3_sent"; cycle.updatedAt = new Date().toISOString(); saveCycle(cycle); processed++
  }
  return processed
}
export function markOverdueContractRenewals(today = todayCairo()) { let changed = 0; for (const cycle of readRenewalStore().cycles) if (!cycle.decision && cycle.contractEnd <= today && !["closed_renewed", "closed_not_renewed", "missed_before_portal"].includes(cycle.status)) { cycle.status = "overdue"; cycle.updatedAt = new Date().toISOString(); saveCycle(cycle); changed++ } return changed }
export function recordRenewalDecision(cycleId: string, decision: "renew" | "not_renew", actor: string, comment?: string) { const cycle = readRenewalStore().cycles.find((item) => item.id === cycleId); if (!cycle) throw new Error("Renewal cycle not found."); cycle.decision = decision; cycle.decisionBy = actor; cycle.decisionAt = new Date().toISOString(); cycle.decisionComment = comment; cycle.status = decision === "renew" ? "decided_renew" : "decided_not_renew"; cycle.updatedAt = new Date().toISOString(); saveCycle(cycle); addRenewalAudit({ id: id(), actor, action: `decision_${decision}`, targetEmail: cycle.employeeEmail, newValue: comment, at: cycle.updatedAt }); return cycle }
