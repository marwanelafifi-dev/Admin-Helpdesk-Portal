import { renewalSlotAt, nextRenewalRun, hrReminderDate, addDays, shiftToWorkday, cycleDates, dueStage, renewalConfig, todayCairo, type RenewalEmployee, type RenewalNotification } from "./contractRenewals"
import { prepareSignedRenewal, finishSignedRenewal, readRenewalStore, replaceEmployees, saveCycle, saveNotification } from "./contractRenewalStore"
import { listDirectoryUsers, updateDirectoryOrganizationInfo } from "./googleDirectory"
import { readUsers } from "./userStore"
import { mailboxList, portalMailboxes, singleMailbox, baseMailbox, employeeOwnsMailbox } from "./emailAudience"
import { roleToFunctionId } from "./functionRegistry"
import { getCompanyFromEmail } from "./userCompany"
import { serverNotificationStore } from "./serverNotificationStore"
import { sendContractRenewalEmail, sendRenewalOutcomeEmail, sendRenewalHrReminderEmail } from "./emailService"
import { renewalTestRecipient } from "./contractRenewalTest"

const id = () => crypto.randomUUID()

/** HR contacts come from the configured HR list and active Si-Ware People roster.
 * Only the named manager can cross the team boundary as a manager recipient. */
export function renewalEmailRecipients(employee: Pick<RenewalEmployee, "email" | "aliases">, configuredHr: string[], manager?: string) {
  const boxes = portalMailboxes("hr")
  const users = readUsers()
  const hrMembers = users.filter(user => {
    if (!user.active) return false
    const role = user.role.trim().toLowerCase()
    const company = user.companyId ?? getCompanyFromEmail(user.email)?.id
    return role === "people team - si-ware systems" || (role === "people team" && company === "si_ware")
  }).map(user => user.email)
  const excluded = new Set(users.filter(user => {
    const team = roleToFunctionId(user.role)
    return !user.active || (team && team !== "hr")
  }).map(user => baseMailbox(user.email.trim().toLowerCase())))
  const allowedHr = mailboxList(configuredHr).filter(email => !boxes.isForeign(email) && !excluded.has(baseMailbox(email)))
  const hr = allowedHr.filter(email => !employeeOwnsMailbox(employee, email))
  const managerEmail = singleMailbox(manager)
  let to = hr
  if (manager !== undefined) to = managerEmail && boxes.isPersonal(managerEmail) && !employeeOwnsMailbox(employee, managerEmail) ? [managerEmail] : []
  const cc = mailboxList([...hr, ...hrMembers]).filter(email =>
    !boxes.isForeign(email) && !excluded.has(baseMailbox(email)) && !employeeOwnsMailbox(employee, email) && !to.includes(email))
  // When the only configured HR addressee is the employee, deliver HR follow-ups to the remaining HR roster.
  if (manager === undefined && !to.length && allowedHr.length && cc.length) return { to: cc, cc: [] }
  return { to, cc }
}

const signingEmployees = new Set<string>()

export async function saveLastRenewalDate(cycleId: string, date: string, actor: string) {
  if (!renewalConfig().writeback) throw new Error("Enable Google Directory write access before confirming a signed contract.")
  const current = readRenewalStore().cycles.find(c => c.id === cycleId)
  if (!current) throw new Error("Renewal cycle not found.")
  const key = current.employeeEmail
  if (signingEmployees.has(key)) throw new Error("This employee's renewal is being updated. Refresh shortly.")
  signingEmployees.add(key)
  try {
    const cycle = prepareSignedRenewal(cycleId, date)
    if (cycle.googleWritebackStatus !== "completed") {
      try {
        const field = process.env.GOOGLE_FIELD_LAST_RENEWAL || "Last_Renewal_Date"
        const user = await updateDirectoryOrganizationInfo(cycle.employeeEmail, { [field]: date })
        if (user.customSchemas?.[process.env.GOOGLE_SCHEMA_NAME || "Organization_Info"]?.[field] !== date) {
          throw new Error("Google Directory did not confirm the renewal date.")
        }
      } catch {
        const message = "Google Directory could not confirm the renewal date. Check the service account write permissions and retry."
        finishSignedRenewal(cycleId, date, actor, message)
        throw new Error(message)
      }
      finishSignedRenewal(cycleId, date, actor)
    }
    refreshRenewalCycles()
    return readRenewalStore().cycles.find(c => c.id === cycleId)!
  } finally {
    signingEmployees.delete(key)
  }
}
function asDate(value: unknown) { return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined }
function normalizeGoogleUser(user: any): RenewalEmployee {
  const schema = process.env.GOOGLE_SCHEMA_NAME || "Organization_Info"; const custom = user.customSchemas?.[schema] ?? {}; const primary = (user.organizations ?? []).find((item: any) => item.primary) ?? {}
  const external = (user.externalIds ?? []).find((item: any) => item.type === "organization")?.value
  const manager = (user.relations ?? []).find((item: any) => item.type === "manager")?.value
  const aliases = mailboxList([...(user.aliases ?? []), ...(user.nonEditableAliases ?? [])])
  return { aliases, email: String(user.primaryEmail ?? "").toLowerCase(), fullName: user.name?.fullName ?? user.primaryEmail ?? "Unknown", employeeId: external, title: primary.title, employeeType: primary.description, department: primary.department, orgUnit: user.orgUnitPath, managerEmail: manager?.toLowerCase(), startDate: asDate(custom[process.env.GOOGLE_FIELD_START_DATE || "Start_Date"]), lastRenewalDate: asDate(custom[process.env.GOOGLE_FIELD_LAST_RENEWAL || "Last_Renewal_Date"]), renewalRequired: custom[process.env.GOOGLE_FIELD_RENEWAL_REQUIRED || "Contract_Renewal_Required"] === true || custom[process.env.GOOGLE_FIELD_RENEWAL_REQUIRED || "Contract_Renewal_Required"] === "true", isActive: !user.suspended && !user.archived, syncedAt: new Date().toISOString() }
}
export async function syncContractRenewalEmployees() {
  const started = new Date().toISOString()
  try { const employees = (await listDirectoryUsers()).map(normalizeGoogleUser).filter((employee) => Boolean(employee.email)); const required = employees.filter((employee) => employee.renewalRequired && employee.isActive); replaceEmployees(employees, { lastRunAt: started, lastSuccessAt: new Date().toISOString(), lastError: undefined, syncedCount: employees.length, activeRequiredCount: required.length }); refreshRenewalCycles(); return { synced: employees.length, required: required.length } }
  catch (error) { replaceEmployees(readRenewalStore().employees, { lastRunAt: started, lastError: error instanceof Error ? error.message : "Directory sync failed" }); throw error }
}
export function refreshRenewalCycles(today = todayCairo()) {
  const store = readRenewalStore(); let created = 0
  for (const employee of store.employees.filter((item) => item.renewalRequired && item.isActive)) {
    if (store.cycles.some(c => c.employeeEmail === employee.email && c.pendingRenewalDate)) continue
    const baseDate = employee.lastRenewalDate || employee.startDate; if (!baseDate) continue
    const existing = store.cycles.find((cycle) => cycle.employeeEmail === employee.email && cycle.baseDate === baseDate); if (existing) continue
    const dates = cycleDates(baseDate); const status = dates.contractEnd < today ? "missed_before_portal" : "scheduled"
    saveCycle({ id: id(), employeeEmail: employee.email, baseDate, ...dates, status, googleWritebackStatus: "not_needed", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); created++
  }
  return created
}

const delivering = new Set<string>()
function isWorkday(date: string) { const day = new Date(date + "T00:00:00Z").getUTCDay(); return day !== 5 && day !== 6 }

async function deliverRenewalEmail(
  cycleId: string, stage: RenewalNotification["stage"], to: string[], cc: string[],
  send: () => Promise<void>, manual = false
): Promise<RenewalNotification["status"]> {
  const preview = cycleId.startsWith("preview-")
  const current = readRenewalStore().notifications.find(n => n.cycleId === cycleId && n.stage === stage && n.channel === "email")
  if (current?.status === "sent" || current?.status === "pending") return current.status
  const now = new Date().toISOString()
  const key = `${cycleId}/${stage}`
  if (delivering.has(key)) return "pending"
  if (!preview && !renewalSlotAt()) return current?.status || "pending"
  if (current?.status === "failed" && !manual &&
      ((current.attempts || 1) >= 3 || (current.nextRetryAt && current.nextRetryAt > now))) return "failed"
  if (current?.status === "dry_run" && renewalConfig().dryRun) return "dry_run"
  const base = { id: current?.id || id(), cycleId, stage, to: to.join(", "), cc, channel: "email" as const }
  if (!preview && renewalConfig().dryRun) {
    if (current?.status === "failed") return "failed"
    saveNotification({ ...base, status: "dry_run", sentAt: now })
    return "dry_run"
  }
  delivering.add(key)
  const attempts = (current?.attempts || 0) + 1
  const record = { ...base, attempts, lastAttemptAt: now }
  try {
    saveNotification({ ...record, status: "pending" })
    try {
      if (!to.length) throw new Error("No eligible primary renewal recipient")
      await send()
    } catch {
      const nextRetryAt = attempts < 3 ? nextRenewalRun().toISOString() : undefined
      saveNotification({ ...record, status: "failed", error: "Email delivery failed. Check the People Team mail settings.", nextRetryAt })
      return "failed"
    }
    saveNotification({ ...record, status: "sent", sentAt: new Date().toISOString() })
    return "sent"
  } finally { delivering.delete(key) }
}

export async function notifyRenewalOutcome(cycleId: string, employeeName: string, manager: string, approved: boolean, reason?: string, manual = false) {
  const preview = cycleId.startsWith("preview-")
  if (manual && !preview && !renewalSlotAt()) throw new Error("Renewal emails are sent Sunday–Thursday, 09:00–17:00 Cairo time.")
  if (manual && !preview && renewalConfig().dryRun) throw new Error("Live delivery retries require live mode.")
  const store = readRenewalStore()
  const employeeTest = cycleId.startsWith("preview-employee-")
  const realCycleId = employeeTest ? store.tests.find(test => test.id === cycleId)?.cycleId : cycleId
  const cycle = store.cycles.find(item => item.id === realCycleId)
  // HR already recorded this outcome during onboarding. Signing follow-ups still apply.
  if (!preview && cycle?.decisionSource === "hr_import") return "hr_recorded"
  const employee = (employeeTest && store.manualEmployees.find(row => row.cycle.id === realCycleId)?.employee) ||
    store.employees.find(item => item.email === cycle?.employeeEmail)
  let audience: { to: string[]; cc: string[] } = { to: [], cc: [] }
  if (preview) {
    if (!employeeTest || (employee && !employeeOwnsMailbox(employee, renewalTestRecipient))) audience.to.push(renewalTestRecipient)
  } else if (employee) {
    audience = renewalEmailRecipients(employee, renewalConfig().hrEmails)
  }
  const { to, cc } = audience
  return deliverRenewalEmail(cycleId, approved ? "renewal_approved" : "renewal_rejected", to, cc,
    () => sendRenewalOutcomeEmail({ to, cc, employeeName, manager, approved, reason, preview }), manual)
}

export async function runContractRenewalNotifications(today = todayCairo(), onlyCycleId?: string, manual = false) {
  if (!isWorkday(today)) return 0
  let processed = 0
  for (const savedCycle of readRenewalStore().cycles) {
    if (onlyCycleId && savedCycle.id !== onlyCycleId) continue
    const store = readRenewalStore()
    const cycle = store.cycles.find(c => c.id === savedCycle.id)!
    const employee = store.employees.find(e => e.email === cycle.employeeEmail)
    const stage = dueStage(cycle, today)
    if (!employee?.isActive || !employee.renewalRequired || !stage || !employee.managerEmail ||
        cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) || store.pausedEmployees.includes(employee.email)) continue
    const prior = store.notifications.find(n => n.cycleId === cycle.id && n.stage === stage && n.channel === "email")
    if (prior?.status === "sent" || prior?.status === "pending") continue
    const config = renewalConfig()
    const { to, cc } = renewalEmailRecipients(employee, config.hrEmails, config.redirectTo || employee.managerEmail)
    const result = await deliverRenewalEmail(cycle.id, stage, to, cc, () => sendContractRenewalEmail({
      to: to[0], cc, managerEmail: employee.managerEmail!, employeeName: employee.fullName,
      managerName: store.employees.find(person => person.email === employee.managerEmail || person.aliases?.includes(employee.managerEmail!))?.fullName
        || readUsers().find(user => user.email.toLowerCase() === employee.managerEmail?.toLowerCase())?.name,
      employeeId: employee.employeeId, title: employee.title, department: employee.department,
      startDate: employee.startDate, lastRenewalDate: employee.lastRenewalDate, contractEnd: cycle.contractEnd,
      noticeNumber: stage === "notice_1" ? 1 : stage === "notice_2" ? 2 : 3,
      noticeDate: today, decisionDeadline: addDays(cycle.notice3, 3), cycleId: cycle.id,
    }), manual)
    if (result !== "sent") continue
    for (const user of readUsers().filter(user => user.active && !employeeOwnsMailbox(employee, user.email) && (user.role === "Full Access" || to.includes(user.email.toLowerCase()) || cc.includes(user.email.toLowerCase())))) {
      serverNotificationStore.add({
        id: `renewal-live-${cycle.id}-${stage}-${user.id}`, userId: user.id, type: "contract_renewal",
        title: `Contract renewal decision: ${employee.fullName}`, description: `A ${stage.replace("_", " ")} is due.`,
        actionUrl: "/departments/hr/contract-renewals", functionIds: ["hr"], createdAt: new Date().toISOString(), read: false,
      })
    }
    const latest = readRenewalStore().cycles.find(c => c.id === cycle.id)!
    if (!latest.decision) {
      latest.status = stage === "notice_1" ? "notice_1_sent" : stage === "notice_2" ? "notice_2_sent" : "notice_3_sent"
      latest.updatedAt = new Date().toISOString()
      saveCycle(latest)
    }
    processed++
  }
  return processed
}

export async function runRenewalHrFollowups(today = todayCairo(), onlyCycleId?: string, manual = false) {
  if (!isWorkday(today)) return
  for (const saved of readRenewalStore().cycles) {
    if (onlyCycleId && saved.id !== onlyCycleId) continue
    let store = readRenewalStore()
    let cycle = store.cycles.find(c => c.id === saved.id)!
    let employee = store.employees.find(e => e.email === cycle.employeeEmail)
    if (!employee?.isActive || !employee.renewalRequired) continue
    if (cycle.decision) {
      await notifyRenewalOutcome(cycle.id, employee.fullName, cycle.decisionBy || employee.managerEmail || "Manager",
        cycle.decision === "renew", cycle.decisionComment, manual)
    }
    // HR can finish the renewal while the outcome email is being delivered.
    store = readRenewalStore()
    cycle = store.cycles.find(c => c.id === saved.id)!
    employee = store.employees.find(e => e.email === cycle.employeeEmail)
    if (!employee?.isActive || !employee.renewalRequired) continue
    if (cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) ||
        ["closed_renewed", "closed_not_renewed", "missed_before_portal"].includes(cycle.status)) continue
    const third = store.notifications.find(n => n.cycleId === cycle.id && n.stage === "notice_3" && n.channel === "email" && n.status === "sent")
    const escalationDue = third?.sentAt && shiftToWorkday(addDays(cycle.notice3, 4))
    const escalation = !cycle.decision && !store.pausedEmployees.includes(employee.email) && escalationDue && today >= escalationDue
    const actionDue = cycle.decision && !cycle.closedAt && today >= hrReminderDate(cycle.contractEnd)
    if (!escalation && !actionDue) continue
    const kind = escalation ? "escalation" as const : "hr_action_reminder" as const
    const { to, cc } = renewalEmailRecipients(employee, renewalConfig().hrEmails)
    const result = await deliverRenewalEmail(cycle.id, kind, to, cc, () => sendRenewalHrReminderEmail({
      to, cc, employeeName: employee.fullName, employeeId: employee.employeeId, manager: employee.managerEmail || "Missing manager",
      contractEnd: cycle.contractEnd, kind, decision: cycle.decision, reason: cycle.decisionComment,
    }), manual)
    if (result !== "sent") continue
    for (const user of readUsers().filter(u => u.active && (to.includes(u.email.toLowerCase()) || cc.includes(u.email.toLowerCase())))) {
      serverNotificationStore.add({
        id: `renewal-${kind}-${cycle.id}-${user.id}`, userId: user.id, type: "contract_renewal",
        title: `${kind === "escalation" ? "Unanswered renewal" : "Contract follow-up due"}: ${employee.fullName}`,
        description: `Contract ends ${cycle.contractEnd}. Review the renewal and complete the HR action.`,
        actionUrl: `/departments/hr/contract-renewals?tab=${cycle.decision ? "decisions" : "notifications"}`,
        functionIds: ["hr"], createdAt: new Date().toISOString(), read: false,
      })
    }
  }
}

export async function retryRenewalDelivery(notificationId: string) {
  if (!renewalSlotAt()) throw new Error("Renewal email retries are available Sunday–Thursday, 09:00–17:00 Cairo time.")
  if (renewalConfig().dryRun) throw new Error("Live delivery retries require live mode. Keep using personal delivery tests while testing.")
  const store = readRenewalStore()
  const record = store.notifications.find(n => n.id === notificationId && n.channel === "email")
  if (!record || record.status !== "failed" || record.cycleId.startsWith("preview-")) throw new Error("Choose a failed live renewal delivery.")
  const cycle = store.cycles.find(c => c.id === record.cycleId)
  const employee = store.employees.find(e => e.email === cycle?.employeeEmail)
  if (!cycle || !employee?.isActive || !employee.renewalRequired) throw new Error("This renewal is no longer active.")
  if (record.stage.startsWith("notice_")) {
    if (dueStage(cycle) !== record.stage || cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) || store.pausedEmployees.includes(employee.email)) {
      throw new Error("This reminder is paused, superseded, or decided. Review the current renewal.")
    }
    await runContractRenewalNotifications(todayCairo(), record.cycleId, true)
  } else {
    if ((record.stage === "escalation" && (cycle.decision || store.pausedEmployees.includes(employee.email))) ||
        (record.stage === "hr_action_reminder" && (!cycle.decision || cycle.closedAt))) {
      throw new Error("This HR follow-up has already been resolved.")
    }
    await runRenewalHrFollowups(todayCairo(), record.cycleId, true)
  }
  return readRenewalStore().notifications.find(n => n.id === notificationId)
}

export function markOverdueContractRenewals(today = todayCairo()) {
  let changed = 0
  for (const cycle of readRenewalStore().cycles) {
    if (!cycle.decision && cycle.contractEnd < today && !["closed_renewed", "closed_not_renewed", "missed_before_portal"].includes(cycle.status)) {
      cycle.status = "overdue"; cycle.updatedAt = new Date().toISOString(); saveCycle(cycle); changed++
    }
  }
  return changed
}
