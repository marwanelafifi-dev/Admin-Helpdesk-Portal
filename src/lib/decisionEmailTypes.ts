export type RecipientStatus = "pending" | "sending" | "accepted" | "temporary" | "failed" | "unconfirmed" | "excluded"

export interface DecisionRecipient {
  email: string
  field: "to" | "cc"
  status: RecipientStatus
  attempts: number
  detail?: string
}

export interface DecisionEmail {
  id: string
  module: string
  title: string
  action: "approved" | "rejected"
  summary: string
  actor: string
  manager: string
  reason?: string
  createdAt: string
  recipients: DecisionRecipient[]
  leaseUntil?: number
  attemptId?: string
  lastAttemptAt?: string
  retryAt?: string
}
