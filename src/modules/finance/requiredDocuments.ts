import { requiresManagerApproval } from "@/lib/functionRegistry"

export const REQUIRED_DOCUMENTS_STATUS = "required_documents"
export const REQUIRED_DOCUMENTS_LABEL = "Required Documents"
export const REQUIRED_DOCUMENTS_INSTRUCTIONS = "Check the Comments tab for Finance's instructions and reply there with the requested documents."

export function financeRequestStatuses(request: { module: string; payload?: unknown }): string[] {
  return [
    "new",
    ...(requiresManagerApproval(request) ? ["awaiting_approval"] : []),
    REQUIRED_DOCUMENTS_STATUS, "in_progress", "completed", "cancelled",
  ]
}
