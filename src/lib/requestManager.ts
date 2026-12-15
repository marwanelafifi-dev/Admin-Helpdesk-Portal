import type { EngineRequest } from "@/services/engineService"
import { readCompanyData, type CompanyDataManagerEntry } from "@/lib/companyDataServerStore"
import { companyFromEmail } from "@/lib/company"
import { readUsers } from "@/lib/userStore"
import { approvalMailbox, isSameApprovalMailbox } from "@/lib/approvalRules"
import { MANAGER_APPROVAL_MODULES } from "@/lib/functionRegistry"

type Manager = { email: string; name: string }

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function personalManager(manager: Manager, requesterEmail: string): Manager | undefined {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(manager.email) &&
    !isSameApprovalMailbox(manager.email, requesterEmail) ? manager : undefined
}

function rosterManager(entries: Array<string | CompanyDataManagerEntry>, selection: string, company: ReturnType<typeof companyFromEmail>): Manager | undefined {
  const key = selection.toLowerCase()
  if (!key) return undefined

  const matches = new Map<string, Manager>()
  for (const entry of entries) {
    const name = text(typeof entry === "string" ? entry : entry?.name)
    const email = approvalMailbox(typeof entry === "string" ? undefined : entry?.email)
    if (name.toLowerCase() !== key && email !== key) continue
    if (email) {
      matches.set(email, { email, name: name || email })
      continue
    }
    // Some existing rosters store names only. Only rostered names may resolve
    // through the company's active portal directory.
    for (const user of readUsers()) {
      if (!user.active || companyFromEmail(user.email) !== company || text(user.name).toLowerCase() !== key) continue
      const address = approvalMailbox(user.email)
      matches.set(address, { email: address, name: text(user.name) || address })
    }
  }
  return matches.size === 1 ? matches.values().next().value : undefined
}

function resolveRequestManager(request: EngineRequest): Manager | undefined {
  const payload = request.payload ?? {}
  if (request.module === "finance_invoice_payment" && payload.poOrContract === "po") {
    const email = approvalMailbox(payload.approverEmail)
    return personalManager({ email, name: text(payload.approverName) || email }, request.requesterEmail)
  }

  const company = companyFromEmail(request.requesterEmail)
  const companyData = readCompanyData(company)
  const storedEmail = approvalMailbox(payload.directManagerEmail)
  const directName = text(payload.directManager) || text(payload.directManagerName)
  const authorized = request.module === "travel" || request.module === "finance_travel_reimbursement"
  let selection = authorized ? text(payload.authorizedManager) : directName
  if (request.module === "shipping") {
    const approvers = payload.approvers as { directManager?: { name?: unknown; userId?: unknown; email?: unknown } } | undefined
    const manager = approvers?.directManager
    selection = text(manager?.name) || text(manager?.userId) || approvalMailbox(manager?.email)
  }

  if ((MANAGER_APPROVAL_MODULES as readonly string[]).includes(request.module)) {
    const manager = rosterManager(authorized ? companyData.authorized_managers : companyData.managers, selection || storedEmail, company)
    return manager && personalManager(manager, request.requesterEmail)
  }

  // Non-approval requests retain their manager contact for notifications.
  const name = text(payload.authorizedManager) || directName
  if (storedEmail) return { email: storedEmail, name: name || storedEmail }
  return rosterManager([...companyData.managers, ...companyData.authorized_managers], name, company)
}

export function resolveRequestManagerEmail(request: EngineRequest): string | undefined {
  return resolveRequestManager(request)?.email
}

export function resolveRequestManagerName(request: EngineRequest): string | undefined {
  return resolveRequestManager(request)?.name
}
