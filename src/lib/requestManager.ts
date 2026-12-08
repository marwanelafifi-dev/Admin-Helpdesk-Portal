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
  const shippingMgrEmail = payload?.approvers?.directManager?.email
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
  // Check both managers and authorized_managers lists
  const cd = readCompanyData(companyFromEmail(request.requesterEmail))
  for (const m of [...(cd.authorized_managers ?? []), ...(cd.managers ?? [])]) {
    if (typeof m === "string") {
      if (m.toLowerCase() === name.toLowerCase() && m.includes("@")) return m.toLowerCase()
    } else if (m && typeof m === "object") {
      if ((m.name ?? "").toLowerCase() === name.toLowerCase()) {
        return ((m.email ?? "") as string).toLowerCase() || undefined
      }
    }
  }
  const user = readUsers().find((item) =>
    item.active &&
    (
      item.email.toLowerCase() === name.toLowerCase() ||
      item.name.trim().toLowerCase() === name.toLowerCase()
    )
  )
  if (user?.email) return user.email.trim().toLowerCase()

  if (name.includes("@")) return name.toLowerCase()
  return undefined
}

/** Find the Direct Manager display name for a request. */
export function resolveRequestManagerName(request: EngineRequest): string | undefined {
  const payload = (request.payload ?? {}) as Record<string, any>

  if (request.module === "finance_invoice_payment" && payload.poOrContract === "po") {
    return String(payload.approverName ?? payload.approverEmail ?? "").trim() || undefined
  }

  // Shipping — name stored directly
  const shippingMgrName = payload?.approvers?.directManager?.name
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
