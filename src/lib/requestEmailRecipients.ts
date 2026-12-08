import type { EngineRequest } from "@/services/engineService"
import { FUNCTION_EMAILS } from "./emailConfig"
import { FUNCTION_TEAM_ROLE, MODULE_REGISTRY, type FunctionId } from "./functionRegistry"
import { resolveRequestManagerEmail } from "./requestManager"
import { readUsers } from "./userStore"

type RequestEmailEvent = "submission" | "status" | "comment" | "assignment" | "approval" | "decision"
const teamRoles = { ...FUNCTION_TEAM_ROLE, hr: "People Team - Si-Ware Systems" }

function activeTeamEmails(owner: FunctionId) {
  const role = teamRoles[owner].toLowerCase()
  return readUsers().filter(user => user.active && user.role.trim().toLowerCase() === role).map(user => user.email)
}

/** Accept one mailbox per stored field. Address lists and display-name syntax must not expand the audience. */
function emails(values: unknown[]) {
  const result = new Set<string>()
  for (const value of values) {
    if (typeof value !== "string") continue
    const email = value.trim().toLowerCase()
    if (/^[a-z0-9.!#$%&'*+/?^_`{|}~-]+@[a-z0-9.-]+\.[a-z0-9-]+$/i.test(email)) result.add(email)
  }
  return [...result]
}

export function requestEmailRecipients(request: EngineRequest, event: RequestEmailEvent, decidingManager?: string) {
  const owner = MODULE_REGISTRY[request.module]?.owner
  if (!owner) throw new Error("Unknown request portal")
  const mailbox = FUNCTION_EMAILS[owner]
  const payload = request.payload ?? {}
  const travel = request.module === "travel"
  const travelLetter = travel && payload.needsHrLetter === true
  const manager = decidingManager || resolveRequestManagerEmail(request)
  const formCc = Array.isArray(payload.ccEmails) ? payload.ccEmails : []
  const contacts = [...formCc, ...(request.adminCc ?? []), manager]
  const to: unknown[] = []
  const cc: unknown[] = []

  switch (event) {
    case "submission":
      to.push(mailbox, ...activeTeamEmails(owner))
      if (owner !== "finance") to.push(request.requesterEmail)
      cc.push(...formCc, manager)
      break
    case "assignment":
      to.push(request.assignedToEmail)
      break
    case "approval":
      to.push(manager)
      cc.push(mailbox, request.requesterEmail, ...contacts)
      break
    case "comment":
      to.push(request.requesterEmail, ...contacts)
      break
    case "decision":
    case "status":
      to.push(mailbox, request.requesterEmail, ...contacts)
      if (travel && request.status === "in_progress") to.push(FUNCTION_EMAILS.finance)
      break
  }

  if (travelLetter && event !== "assignment") cc.push(FUNCTION_EMAILS.hr, ...activeTeamEmails("hr"))

  const allowedMailbox = (address: string) => {
    const base = address.replace(/\+[^@]*@/, "@")
    if (!Object.values(FUNCTION_EMAILS).includes(base)) return true
    if (event === "assignment") return false
    if (base === FUNCTION_EMAILS.hr && travelLetter) return true
    if (event === "comment") return false
    return base === mailbox || (travel && base === FUNCTION_EMAILS.finance)
  }
  const recipients = emails(to).filter(allowedMailbox).filter(email =>
    event !== "approval" || !Object.values(FUNCTION_EMAILS).includes(email.replace(/\+[^@]*@/, "@"))
  )
  return { to: recipients, cc: emails(cc).filter(email => allowedMailbox(email) && !recipients.includes(email)) }
}
