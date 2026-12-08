import { FUNCTION_EMAILS, readEmailConfig, type EmailFunctionId } from "./emailConfig"
import { FUNCTION_IDS } from "./functionRegistry"

/** Each field represents one mailbox, including when passed to SMTP as a string. */
export function singleMailbox(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  const email = value.trim().toLowerCase()
  return /^[a-z0-9.!#$%&'*+/?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(email) ? email : undefined
}

export function mailboxList(values: unknown[]) {
  return [...new Set(values.map(singleMailbox).filter((email): email is string => Boolean(email)))]
}

export function baseMailbox(address: string) {
  return address.replace(/\+[^@]*@/, "@")
}

export function employeeOwnsMailbox(employee: { email: string; aliases?: string[] }, address: string) {
  const recipient = baseMailbox(address.trim().toLowerCase())
  return mailboxList([employee.email, ...(employee.aliases ?? [])]).some(email => baseMailbox(email) === recipient)
}

/** Include separately configured sending accounts such as Finance's sender as well as AP. */
export function portalMailboxes(owner: EmailFunctionId) {
  const own = new Set<string>()
  const foreign = new Set<string>()
  for (const fn of FUNCTION_IDS) {
    const addresses = mailboxList([FUNCTION_EMAILS[fn], readEmailConfig(fn)?.values.smtp_user,
      ...(fn === "admin" ? [process.env.SMTP_USER, process.env.SMTP_FROM?.match(/<([^>]+)>/)?.[1] || process.env.SMTP_FROM] : []),
    ])
    for (const address of addresses) (fn === owner ? own : foreign).add(baseMailbox(address))
  }
  return {
    isPersonal: (address: string) => !own.has(baseMailbox(address)) && !foreign.has(baseMailbox(address)),
    isForeign: (address: string) => foreign.has(baseMailbox(address)),
  }
}
