/** Browser-safe approval state rules shared by UI and server workflows. */
export function hasRecordedApproval(request: {
  statusHistory?: Array<{ comment?: string | null }>
}): boolean {
  return (request.statusHistory ?? []).some((entry) =>
    /^Approved by (?:(Direct|Authorized) Manager|Selected Approver)/i.test(entry.comment ?? "")
  )
}

export function hasStartedApproval(request: {
  status: string
  statusHistory?: Array<{ status?: string; comment?: string | null }>
}): boolean {
  return request.status === "awaiting_approval" ||
    (request.statusHistory ?? []).some(entry => entry.status === "awaiting_approval") ||
    hasRecordedApproval(request)
}

const processingStatuses = new Set(["in_progress", "on_hold", "in_customs", "in_transit", "delivered", "completed"])

export function isProcessingStatus(status: string): boolean {
  return processingStatuses.has(status)
}

export function approvalMailbox(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : ""
}

export function isSameApprovalMailbox(first: unknown, second: unknown): boolean {
  const mailbox = (value: unknown) => approvalMailbox(value).replace(/\+[^@]+(?=@)/, "")
  return Boolean(mailbox(first) && mailbox(first) === mailbox(second))
}

export function managerApprovalDate(request: {
  requesterEmail?: string
  statusHistory?: Array<{ status?: string; comment?: string | null; changedBy?: string; changedAt?: string }>
}): string | undefined {
  const approval = (request.statusHistory ?? []).find(entry =>
    entry.status === "in_progress" &&
    /^Approved by (?:Direct Manager|Authorized Manager|Selected Approver)$/.test(entry.comment ?? "") &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(approvalMailbox(entry.changedBy)) &&
    Number.isFinite(Date.parse(entry.changedAt ?? "")) &&
    !isSameApprovalMailbox(entry.changedBy, request.requesterEmail))
  return approval?.changedAt
}
