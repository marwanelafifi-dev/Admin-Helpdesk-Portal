export type RenewalStage = "notice_1" | "notice_2" | "notice_3" | "catchup"
export type RenewalStatus = "scheduled" | "notice_1_sent" | "notice_2_sent" | "notice_3_sent" | "overdue" | "decided_renew" | "decided_not_renew" | "pending_google_update" | "closed_renewed" | "closed_not_renewed" | "missed_before_portal"

export type RenewalEmployee = {
  email: string; aliases?: string[]; fullName: string; employeeId?: string; title?: string; department?: string; employeeType?: string; orgUnit?: string
  managerEmail?: string; startDate?: string; lastRenewalDate?: string; renewalRequired: boolean; isActive: boolean; syncedAt: string
}

export type RenewalCycle = {
  id: string; employeeEmail: string; baseDate: string; contractEnd: string; notice1: string; notice2: string; notice3: string
  status: RenewalStatus; decision?: "renew" | "not_renew"; decisionBy?: string; decisionAt?: string; decisionComment?: string
  decisionSource?: "hr_import"
  closedBy?: string; closedAt?: string; newRenewalDate?: string; pendingRenewalDate?: string; googleWritebackStatus?: "not_needed" | "pending" | "completed" | "failed"; googleWritebackError?: string
  createdAt: string; updatedAt: string
  closureAction?: string; closureDate?: string
}

export type RenewalNotification = { id: string; cycleId: string; stage: RenewalStage | "renewal_approved" | "renewal_rejected" | "escalation" | "hr_action_reminder"; sentAt?: string; decisionDeadline?: string; to: string; cc: string[]; channel: "email" | "in_app"; status: "pending" | "sent" | "failed" | "dry_run"; error?: string; attempts?: number; lastAttemptAt?: string; nextRetryAt?: string; managerEmail?: string }
export type RenewalAudit = { id: string; actor: string; action: string; targetEmail: string; oldValue?: string; newValue?: string; at: string }
export function isTestEmailLog(notice: RenewalNotification) {
  return notice.channel === "email" && (notice.status === "dry_run" || notice.cycleId.startsWith("preview-"))
}
export type RenewalSyncStatus = { lastAutomaticSlot?: string; lastRunAt?: string; lastSuccessAt?: string; lastError?: string; activeRequiredCount: number; syncedCount: number }

export type RenewalTest = Pick<RenewalCycle, "decision" | "decisionBy" | "decisionAt" | "decisionComment" | "newRenewalDate" | "closedAt" | "closedBy" | "closureAction" | "closureDate"> & {
  id: string; cycleId: string; employeeName: string
}
export type ManualRenewal = { employee: RenewalEmployee; cycle: RenewalCycle }
export type RenewalStore = { inclusiveContractEnds: true; manualEmployees: ManualRenewal[]; tests: RenewalTest[]; pausedEmployees: string[]; employees: RenewalEmployee[]; cycles: RenewalCycle[]; notifications: RenewalNotification[]; audit: RenewalAudit[]; sync: RenewalSyncStatus }

const bool = (value: string | undefined, fallback = false) => value === undefined ? fallback : value.toLowerCase() === "true"
export const renewalConfig = () => ({
  contractLengthMonths: Number(process.env.CONTRACT_LENGTH_MONTHS ?? 12), notice1Months: Number(process.env.NOTICE_1_MONTHS ?? 9),
  notice2Days: Number(process.env.NOTICE_2_DAYS ?? 7), notice3Days: Number(process.env.NOTICE_3_DAYS ?? 10),
  // Notices must be delivered during the Egypt working week (Sunday–Thursday).
  shiftWeekend: bool(process.env.SHIFT_WEEKEND_TO_NEXT_WORKDAY, true),
  // A redirected batch is a rehearsal. Only the personal test sends rehearsal mail.
  dryRun: bool(process.env.NOTIFICATIONS_DRY_RUN, process.env.NODE_ENV !== "production") || Boolean(process.env.NOTIFICATIONS_REDIRECT_TO?.trim()),
  redirectTo: process.env.NOTIFICATIONS_REDIRECT_TO?.trim(), hrEmails: (process.env.HR_NOTIFY_EMAILS ?? "human.resources@si-ware.com").split(",").map((v) => v.trim()).filter(Boolean),
  writeback: bool(process.env.GOOGLE_WRITEBACK_ENABLED),
})

export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number)
  const targetMonth = month - 1 + months; const targetYear = year + Math.floor(targetMonth / 12); const normalizedMonth = ((targetMonth % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate()
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`
}
export function addDays(date: string, days: number): string { const value = new Date(`${date}T00:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10) }
export function renewalDecisionDeadline(scheduledThird: string, noticeDate = scheduledThird): string {
  return addDays(noticeDate > scheduledThird ? noticeDate : scheduledThird, 3)
}

export function resolveRenewalManager(address: string | undefined, employees: RenewalEmployee[]): string | undefined {
  const email = address?.trim().toLowerCase()
  if (!email) return undefined
  const match = employees.find(employee => employee.email.trim().toLowerCase() === email) ??
    employees.find(employee => employee.aliases?.some(alias => alias.trim().toLowerCase() === email))
  return match?.email.trim().toLowerCase() ?? email
}

export function latestRenewalNotice(notifications: RenewalNotification[], cycleId: string, stage: RenewalStage) {
  return notifications.findLast(notice => notice.cycleId === cycleId && notice.stage === stage && notice.channel === "email")
}

export function renewalNoticeForManager(notice: RenewalNotification | undefined, managerEmail: string | undefined, employees: RenewalEmployee[]) {
  if (!notice || !managerEmail) return undefined
  if (!notice.managerEmail && (notice.status === "failed" || notice.status === "dry_run")) return notice
  return resolveRenewalManager(notice.managerEmail || notice.to, employees) === managerEmail ? notice : undefined
}

export function finalRenewalNoticesForManager(
  cycleId: string, notifications: RenewalNotification[], managerEmail: string | undefined, employees: RenewalEmployee[],
): RenewalNotification[] {
  const notice = renewalNoticeForManager(latestRenewalNotice(notifications, cycleId, "notice_3"), managerEmail, employees)
  return notice ? [notice] : []
}

export function managerRenewalStage(
  cycle: RenewalCycle, notifications: RenewalNotification[], managerEmail: string | undefined, employees: RenewalEmployee[], today = todayCairo(),
) {
  const priorFinal = notifications.findLast(notice => notice.cycleId === cycle.id &&
    notice.stage === "notice_3" && notice.channel === "email" && notice.status === "sent")
  const currentFinal = finalRenewalNoticesForManager(cycle.id, notifications, managerEmail, employees)[0]
  const priorDeadline = priorFinal && sentRenewalDecisionDeadline(cycle, [priorFinal])
  const canReissue = Boolean(managerEmail && priorFinal && currentFinal?.status !== "sent" &&
    (today <= cycle.contractEnd || (priorDeadline && today <= priorDeadline)))
  return dueStage(cycle, today, canReissue)
}

export function sentRenewalDecisionDeadline(cycle: RenewalCycle, notifications: RenewalNotification[]): string | undefined {
  const finalNotice = notifications.find(notice =>
    notice.cycleId === cycle.id && notice.stage === "notice_3" && notice.channel === "email" && notice.status === "sent")
  if (finalNotice?.decisionDeadline) return finalNotice.decisionDeadline
  if (finalNotice?.sentAt && Number.isFinite(Date.parse(finalNotice.sentAt))) {
    return renewalDecisionDeadline(cycle.notice3, todayCairo(new Date(finalNotice.sentAt)))
  }
  return finalNotice ? renewalDecisionDeadline(cycle.notice3) : undefined
}

export function isRenewalDecisionClosed(cycle: RenewalCycle, notifications: RenewalNotification[], today = todayCairo()): boolean {
  const deadline = sentRenewalDecisionDeadline(cycle, notifications)
  return deadline !== undefined && today > deadline
}

export function renewalHrEscalation(cycle: RenewalCycle, notifications: RenewalNotification[]) {
  const deadline = sentRenewalDecisionDeadline(cycle, notifications)
  return {
    due: shiftToWorkday(addDays(deadline ?? cycle.contractEnd, 1)),
    finalNoticeSent: deadline !== undefined,
  }
}

export function isInterruptedRenewalDelivery(notice: RenewalNotification, now: number): boolean {
  if (notice.channel !== "email" || notice.status !== "pending" || notice.cycleId.startsWith("preview-")) return false
  const attemptedAt = Date.parse(notice.lastAttemptAt ?? "")
  // Leave time for the SMTP timeouts and retries of another running process.
  return !Number.isFinite(attemptedAt) || now - attemptedAt >= 30 * 60 * 1000
}
export function shiftToWorkday(date: string): string { const day = new Date(`${date}T00:00:00Z`).getUTCDay(); return day === 5 ? addDays(date, 2) : day === 6 ? addDays(date, 1) : date }
export function hrReminderDate(contractEnd: string) {
  const date = addDays(contractEnd, -7)
  const day = new Date(date + "T00:00:00Z").getUTCDay()
  return day === 5 ? addDays(date, -1) : day === 6 ? addDays(date, -2) : date
}
export function cycleDates(baseDate: string) {
  const c = renewalConfig(); const adjust = (value: string) => c.shiftWeekend ? shiftToWorkday(value) : value
  const contractEnd = addDays(addMonths(baseDate, c.contractLengthMonths), -1)
  const notice1 = adjust(addMonths(baseDate, c.notice1Months))
  return { contractEnd, notice1, notice2: adjust(addDays(notice1, c.notice2Days)), notice3: adjust(addDays(notice1, c.notice3Days)) }
}
export function todayCairo(now = new Date()): string { return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now) }

export function renewalSlotAt(now = new Date()) {
  const date = todayCairo(now)
  const day = new Date(date + "T00:00:00Z").getUTCDay()
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" }).format(now))
  if (day === 5 || day === 6 || hour < 9 || hour >= 17) return undefined
  return date + (hour >= 15 ? "T15:00" : "T09:00")
}

export function nextRenewalRun(now = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  })
  for (let days = 0; days <= 7; days++) {
    const date = addDays(todayCairo(now), days)
    const day = new Date(date + "T00:00:00Z").getUTCDay()
    if (day === 5 || day === 6) continue
    for (const hour of [9, 15]) {
      const target = Date.parse(date + "T" + String(hour).padStart(2, "0") + ":00:00Z")
      let timestamp = target
      // Resolve Cairo wall time through Intl, including seasonal UTC offsets.
      for (let pass = 0; pass < 2; pass++) {
        const parts = formatter.formatToParts(new Date(timestamp))
        const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(p => p.type === type)?.value)
        const local = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"))
        timestamp += target - local
      }
      if (timestamp > now.getTime()) return new Date(timestamp)
    }
  }
  throw new Error("Could not calculate the next renewal run.")
}
export function dueStage(cycle: RenewalCycle, today = todayCairo(), reissueFinalNotice = false): RenewalStage | null {
  if (cycle.decision || ["closed_renewed", "closed_not_renewed", "missed_before_portal", "pending_google_update"].includes(cycle.status)) return null
  if (reissueFinalNotice) return "notice_3"
  if (today > cycle.contractEnd) return null
  if (today >= cycle.notice3) return "notice_3"; if (today >= cycle.notice2) return "notice_2"; if (today >= cycle.notice1) return "notice_1"; return null
}
