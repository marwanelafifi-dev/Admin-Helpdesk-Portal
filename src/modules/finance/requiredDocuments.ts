import { requiresManagerApproval } from "@/lib/functionRegistry"

export const REQUIRED_DOCUMENTS_STATUS = "required_documents"
export const REQUIRED_DOCUMENTS_LABEL = "Missing Documents"
export const REQUIRED_DOCUMENTS_INSTRUCTIONS = "Check the Comments tab for Finance's instructions and reply there with the requested documents."

export const FINANCE_REQUEST_STATUSES = [
  "new", REQUIRED_DOCUMENTS_STATUS, "awaiting_approval", "in_progress", "completed", "cancelled",
] as const

const FINANCE_STATUSES_WITHOUT_APPROVAL = FINANCE_REQUEST_STATUSES.filter(status => status !== "awaiting_approval")

export function financeRequestStatuses(request: { module: string; payload?: unknown }): readonly string[] {
  return requiresManagerApproval(request) ? FINANCE_REQUEST_STATUSES : FINANCE_STATUSES_WITHOUT_APPROVAL
}
