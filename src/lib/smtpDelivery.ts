import { singleMailbox } from "./emailAudience"

export type SmtpResult = { email: string; status: "accepted" | "temporary" | "failed" | "unconfirmed"; detail?: string }
type Reply = { recipient?: string; command?: string; code?: string; responseCode?: number; response?: string }
type Report = Reply & { accepted?: unknown[]; rejected?: unknown[]; rejectedErrors?: Reply[] }

function mailbox(value: unknown) {
  return singleMailbox(typeof value === "object" && value && "address" in value ? value.address : value)
}

export function smtpResults(addresses: string[], info?: Report, error?: Report): SmtpResult[] {
  const accepted = new Set(info?.accepted?.map(mailbox))
  const rejected = new Set(info?.rejected?.map(mailbox))
  const failures = new Map((info?.rejectedErrors ?? error?.rejectedErrors ?? []).map(item => [mailbox(item.recipient), item]))
  return addresses.map(email => {
    if (accepted.has(email)) return { email, status: "accepted" }
    const failure = failures.get(email) ?? error
    const code = failure?.responseCode
    if (code && code >= 400 && code < 600) {
      return { email, status: code < 500 ? "temporary" : "failed", detail: "SMTP " + code }
    }
    if (rejected.has(email)) return { email, status: "failed", detail: "Mailbox rejected by mail server" }
    if (["EDNS", "ENOTFOUND", "ECONNREFUSED", "EAUTH"].includes(failure?.code ?? "")) {
      return { email, status: "temporary", detail: "Sender connection or authentication failed" }
    }
    return { email, status: "unconfirmed", detail: "Mail server acceptance could not be confirmed" }
  })
}

export class SmtpDeliveryError extends Error {
  constructor(readonly results: SmtpResult[]) {
    super(results.map(r => r.email + ": " + r.status + (r.detail ? " (" + r.detail + ")" : "")).join(", "))
  }
}
