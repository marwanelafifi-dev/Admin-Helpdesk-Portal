export const FINANCE_EMAIL_EVENTS = ["submission", "status", "comment", "approval", "decision", "assignment", "sla"] as const
export type FinanceEmailEvent = (typeof FINANCE_EMAIL_EVENTS)[number]
export type FinanceEmailPolicy = Record<FinanceEmailEvent, { ap: boolean; team: boolean }>

export const FINANCE_EMAIL_LABELS: Record<FinanceEmailEvent, string> = {
  submission: "New request",
  status: "Status change",
  comment: "Comment added",
  approval: "Approval email",
  decision: "Approval decision",
  assignment: "Request assignment",
  sla: "SLA reminder",
}

export const DEFAULT_FINANCE_EMAIL_POLICY: FinanceEmailPolicy = {
  submission: { ap: true, team: true },
  status: { ap: true, team: false },
  comment: { ap: false, team: false },
  approval: { ap: true, team: false },
  decision: { ap: true, team: false },
  assignment: { ap: false, team: true },
  sla: { ap: true, team: false },
}
