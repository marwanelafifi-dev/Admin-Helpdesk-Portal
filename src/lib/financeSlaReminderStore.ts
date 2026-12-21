import fs from "fs"
import path from "path"

export interface RequestSlaReminderRecord {
  id: string
  requestId: string
  requestTitle: string
  module: string
  requesterName: string
  slaStartedAt: string
  slaBasis: "submission" | "approval"
  deadlineDate: string
  sentAt: string
  slaWorkingDays?: number
  reminderWorkingDay?: number
  /** Set only after the destination mailbox accepts the SLA reminder email. */
  emailSentAt?: string
  emailDeliveredTo?: string[]
  /** Durable audit markers prevent duplicate automatic audit records. */
  auditLoggedAt?: string
  emailAuditLoggedAt?: string
}

export type SlaPortal = "finance" | "hr"

function createReminderStore(portal: SlaPortal) {
  const file = path.join(process.cwd(), "data", portal + "-sla-reminders.json")

  function ensureStore() {
    const dir = path.dirname(file)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify([]), "utf-8")
  }

  function read(): RequestSlaReminderRecord[] {
    try {
      ensureStore()
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8"))
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  function add(record: RequestSlaReminderRecord): boolean {
    const all = read()
    if (all.some((item) => item.id === record.id || (item.requestId === record.requestId && item.slaStartedAt === record.slaStartedAt))) return false
    fs.writeFileSync(file, JSON.stringify([record, ...all], null, 2), "utf-8")
    return true
  }

  function recordEmailDelivery(reminderId: string, delivered: string[], recipients: string[], sentAt: string): boolean {
    const all = read()
    const reminder = all.find((item) => item.id === reminderId)
    if (!reminder || reminder.emailSentAt) return false
    const accepted = new Set([...(reminder.emailDeliveredTo ?? []), ...delivered])
    reminder.emailDeliveredTo = [...accepted]
    if (recipients.length && recipients.every(email => accepted.has(email))) reminder.emailSentAt = sentAt
    fs.writeFileSync(file, JSON.stringify(all, null, 2), "utf-8")
    return Boolean(reminder.emailSentAt)
  }

  function markAudited(reminderId: string, kind: "reminder" | "email", loggedAt: string): boolean {
    const all = read()
    const reminder = all.find((item) => item.id === reminderId)
    const key = kind === "reminder" ? "auditLoggedAt" : "emailAuditLoggedAt"
    if (!reminder || reminder[key]) return false
    reminder[key] = loggedAt
    fs.writeFileSync(file, JSON.stringify(all, null, 2), "utf-8")
    return true
  }

  function updateDeadline(reminderId: string, deadline: string): void {
    const all = read()
    const reminder = all.find((item) => item.id === reminderId)
    if (!reminder || reminder.deadlineDate === deadline) return
    reminder.deadlineDate = deadline
    fs.writeFileSync(file, JSON.stringify(all, null, 2), "utf-8")
  }

  return { read, add, recordEmailDelivery, markAudited, updateDeadline }
}

export const slaReminderStores = { finance: createReminderStore("finance"), hr: createReminderStore("hr") }
export const readFinanceSlaReminders = slaReminderStores.finance.read
