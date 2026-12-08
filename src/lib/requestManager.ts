import type { EngineRequest } from "@/services/engineService"
import { readCompanyData } from "@/lib/companyDataServerStore"
import { companyFromEmail } from "@/lib/company"
import { readUsers } from "@/lib/userStore"

/** Find the Direct Manager email for a Purchase / HR / Shipping request. */
export function resolveRequestManagerEmail(request: EngineRequest): string | undefined {
  const payload = (request.payload ?? {}) as Record<string, any>

  if (request.module === "finance_invoice_payment" && payload.poOrContract === "po") {
    const approverEmail = typeof payload.approverEmail === "string" ? payload.approverEmail.trim().toLowerCase() : ""
    return approverEmail || undefined
  }

  // Shipping uses approvers.directManager.{name,email}
  const shippingMgrEmail = request.module === "shipping" && payload?.approvers?.directManager?.email
  if (typeof shippingMgrEmail === "string" && shippingMgrEmail.trim()) {
    return shippingMgrEmail.trim().toLowerCase()
  }

  const storedManagerEmail = payload.directManagerEmail
  if (typeof storedManagerEmail === "string" && storedManagerEmail.trim()) {
    return storedManagerEmail.trim().toLowerCase()
  }

  // Travel uses authorizedManager; Purchase/HR use directManager
  const name = (
    typeof payload.authorizedManager === "string" ? payload.authorizedManager.trim() :
    typeof payload.directManager === "string" ? payload.directManager.trim() :
    typeof payload.directManagerName === "string" ? payload.directManagerName.trim() : ""
  )
  if (!name) return undefined
  // Prefer a persisted address. A legacy display name must identify one mailbox.
  const cd = readCompanyData(companyFromEmail(request.requesterEmail))
  const key = name.toLowerCase()
  if (key.includes("@")) return key
  const listed = [...(cd.authorized_managers ?? []), ...(cd.managers ?? [])].flatMap(entry =>
    entry && typeof entry !== "string" && entry.name?.trim().toLowerCase() === key && entry.email ? [entry.email] : [])
  const matches = listed.length ? listed : readUsers().filter(user => user.active &&
    user.name.trim().toLowerCase() === key && companyFromEmail(user.email) === companyFromEmail(request.requesterEmail))
    .map(user => user.email)
  const addresses = [...new Set(matches.map(email => email.trim().toLowerCase()).filter(Boolean))]
  return addresses.length === 1 ? addresses[0] : undefined
}

/** Find the Direct Manager display name for a request. */
export function resolveRequestManagerName(request: EngineRequest): string | undefined {
  const payload = (request.payload ?? {}) as Record<string, any>

  if (request.module === "finance_invoice_payment" && payload.poOrContract === "po") {
    return String(payload.approverName ?? payload.approverEmail ?? "").trim() || undefined
  }

  // Shipping — name stored directly
  const shippingMgrName = request.module === "shipping" && payload?.approvers?.directManager?.name
  if (typeof shippingMgrName === "string" && shippingMgrName.trim()) return shippingMgrName.trim()

  // Travel uses authorizedManager; Purchase/HR use directManager
  const name = (
    typeof payload.authorizedManager === "string" ? payload.authorizedManager.trim() :
    typeof payload.directManager === "string" ? payload.directManager.trim() :
    typeof payload.directManagerName === "string" ? payload.directManagerName.trim() : ""
  )
  if (name) return name
  return undefined
}
