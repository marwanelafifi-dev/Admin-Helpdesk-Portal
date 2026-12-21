import { cairoDate, dateKey, type LocalDate } from "@/lib/requestSlaCalendar"
import { managerApprovalDate } from "@/lib/approvalRules"
import { requiresManagerApproval } from "@/lib/functionRegistry"
import type { EngineRequest } from "@/services/engineService"
import { REQUIRED_DOCUMENTS_LABEL, REQUIRED_DOCUMENTS_STATUS } from "./requiredDocuments"

// Retained for compatibility with existing request payloads.
export const FINANCE_PRIORITIES = ["Normal", "Urgent"] as const
export type FinancePriority = (typeof FINANCE_PRIORITIES)[number]

export const FINANCE_PROCESSING_DAYS = 4
export const FINANCE_REMINDER_DAY = 3

export function normalizeFinanceSlaDays(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10)
  return Number.isInteger(parsed) && parsed >= 2 && parsed <= 60 ? parsed : FINANCE_PROCESSING_DAYS
}

export function normalizeFinanceReminderDay(value: unknown, slaDays: number): number {
  const parsed = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10)
  return Number.isInteger(parsed) && parsed >= 1 && parsed < slaDays
    ? parsed
    : Math.min(FINANCE_REMINDER_DAY, slaDays - 1)
}

/** Requests requiring approval begin their processing period after approval. */
export function financeSlaNote(hasApproval: boolean = false, processingDays: number = FINANCE_PROCESSING_DAYS): string {
  return hasApproval
    ? `Your request will be completed within ${processingDays} working days after receiving the required approval.`
    : `Your request will be completed within ${processingDays} working days after submission. If approval is required, this period starts after receiving approval.`
}

export const FINANCE_MISSING_DOCS_NOTE =
  `The Finance SLA pauses in ${REQUIRED_DOCUMENTS_LABEL}. It resumes when you attach a file in Comments or when Finance changes the status.`

export function financeSlaStart(request: EngineRequest): { at: string; basis: "submission" | "approval" } | null {
  if (request.status === REQUIRED_DOCUMENTS_STATUS || request.status === "draft") return null
  const approvedAt = managerApprovalDate(request)
  if (approvedAt) return { at: approvedAt, basis: "approval" }
  if (requiresManagerApproval(request) || request.status === "awaiting_approval") return null
  return { at: request.createdAt, basis: "submission" }
}

export function financeSlaExcludedDays(history: readonly { status: string; changedAt: string }[] = []) {
  const periods: Array<{ from: string; until: string }> = []
  let pausedOn: string | undefined
  for (const entry of history) {
    const timestamp = Date.parse(entry.changedAt)
    if (!Number.isFinite(timestamp)) continue
    if (entry.status === REQUIRED_DOCUMENTS_STATUS) {
      pausedOn ??= dateKey(cairoDate(new Date(timestamp)))
    } else if (pausedOn) {
      // The Cairo working day on which Finance resumes work counts again.
      periods.push({ from: pausedOn, until: dateKey(cairoDate(new Date(timestamp))) })
      pausedOn = undefined
    }
  }
  return (date: LocalDate) => {
    const day = dateKey(date)
    return periods.some(period => period.from <= day && day < period.until)
  }
}
