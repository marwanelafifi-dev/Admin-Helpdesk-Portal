import type { EngineRequest } from "@/services/engineService"
import { baseMailbox, mailboxList, portalMailboxes, singleMailbox } from "./emailAudience"
import { FUNCTION_EMAILS, readFinanceEmailPolicy } from "./emailConfig"
import type { FinanceEmailEvent, FinanceEmailPolicy } from "./financeEmailPolicy"
import { FUNCTION_TEAM_ROLE, MODULE_REGISTRY, roleToFunctionId, type FunctionId } from "./functionRegistry"
import { visibleRequests } from "./requestAccess"
import { resolveRequestManagerEmail } from "./requestManager"
import { readRoles } from "./rolesStore"
import { findUserByEmail, findUserById, readUsers } from "./userStore"

type RequestEmailEvent = Exclude<FinanceEmailEvent, "sla">
const teamRoles = { ...FUNCTION_TEAM_ROLE, hr: "People Team - Si-Ware Systems" }

function activeTeamEmails(owner: FunctionId) {
  const role = teamRoles[owner].toLowerCase()
  return readUsers().filter(user => user.active && user.role.trim().toLowerCase() === role).map(user => user.email)
}

function financeTeamRecipients(request: EngineRequest, event: FinanceEmailEvent) {
  const roles = new Map(readRoles().map(role => [role.name.trim().toLowerCase(), role]))
  const mailboxes = portalMailboxes("finance")
  const eligible = readUsers().filter(user => {
    if (!user.active || roleToFunctionId(user.role) !== "finance") return false
    const roleName = user.role.trim().toLowerCase()
    const role = roles.get(roleName)
    // Keep the original submission audience on deployments without a stored base role.
    if (!role) return event === "submission" && roleName === FUNCTION_TEAM_ROLE.finance.toLowerCase()
    return visibleRequests({ ...user, permissions: role.permissions, readAllModules: role.readAllModules, readModules: role.readModules }, [request]).length > 0
  })
  return mailboxList(eligible.map(user => user.email)).filter(mailboxes.isPersonal)
}

export function financeSlaEmailRecipients(request: EngineRequest) {
  const { ap, team } = readFinanceEmailPolicy().sla
  return mailboxList([...(ap ? [FUNCTION_EMAILS.finance] : []), ...(team ? financeTeamRecipients(request, "sla") : [])])
}

export function requestEmailRecipients(request: EngineRequest, event: RequestEmailEvent, decidingManager?: string) {
  const financePolicy = MODULE_REGISTRY[request.module]?.owner === "finance" ? readFinanceEmailPolicy()[event] : undefined
  return resolveRecipients(request, event, decidingManager, financePolicy)
}

export function requestNotificationRecipients(request: EngineRequest, event: "submission" | "status") {
  return resolveRecipients(request, event)
}

function resolveRecipients(request: EngineRequest, event: RequestEmailEvent, decidingManager?: string, financePolicy?: FinanceEmailPolicy[FinanceEmailEvent]) {
  const owner = MODULE_REGISTRY[request.module]?.owner
  if (!owner) throw new Error("Unknown request portal")
  const mailbox = FUNCTION_EMAILS[owner]
  const payload = request.payload ?? {}
  const travel = request.module === "travel"
  const travelLetter = travel && payload.needsHrLetter === true
  const manager = decidingManager || resolveRequestManagerEmail(request)
  const formCc = Array.isArray(payload.ccEmails) ? payload.ccEmails : []
  const contacts = [...formCc, ...(request.adminCc ?? []), manager]
  const mailboxCopies = financePolicy?.ap === false ? [] : [mailbox]
  const teamCopies = financePolicy?.team && event !== "assignment" ? financeTeamRecipients(request, event) : []
  const to: unknown[] = []
  const cc: unknown[] = []

  switch (event) {
    case "submission":
      to.push(...mailboxCopies, ...(financePolicy ? teamCopies : activeTeamEmails(owner)), request.requesterEmail)
      cc.push(...formCc, manager)
      break
    case "assignment": {
      const address = singleMailbox(request.assignedToEmail)
      const assignee = financePolicy?.team === false && address
        ? (request.assignedToId && findUserById(request.assignedToId)) || findUserByEmail(address)
        : undefined
      if (!assignee || roleToFunctionId(assignee.role) !== "finance" ||
        (address && mailboxList([request.requesterEmail, ...contacts]).includes(address))) to.push(address)
      if (financePolicy?.ap) cc.push(mailbox)
      break
    }
    case "approval":
      to.push(manager)
      cc.push(...mailboxCopies, ...teamCopies, request.requesterEmail, ...contacts)
      break
    case "comment":
      to.push(request.requesterEmail, ...contacts, ...teamCopies)
      if (financePolicy?.ap) to.push(mailbox)
      break
    case "decision":
    case "status":
      to.push(...mailboxCopies, request.requesterEmail, ...contacts, ...teamCopies)
      if (travel && request.status === "in_progress") to.push(FUNCTION_EMAILS.finance)
      break
  }

  if (travelLetter && event !== "assignment") cc.push(FUNCTION_EMAILS.hr, ...activeTeamEmails("hr"))

  const mailboxes = portalMailboxes(owner)
  const allowedMailbox = (address: string) => {
    if (mailboxes.isPersonal(address)) return true
    const base = baseMailbox(address)
    if (financePolicy?.ap && address === mailbox) return true
    if (event === "assignment") return false
    if (base === FUNCTION_EMAILS.hr && travelLetter) return true
    if (event === "comment") return false
    return !mailboxes.isForeign(address) || (travel && base === FUNCTION_EMAILS.finance)
  }
  const recipients = mailboxList(to).filter(allowedMailbox).filter(email =>
    event !== "approval" || mailboxes.isPersonal(email)
  )
  return { to: recipients, cc: mailboxList(cc).filter(email => allowedMailbox(email) && !recipients.includes(email)) }
}
