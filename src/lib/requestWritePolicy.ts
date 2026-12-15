import { isDeepStrictEqual } from "node:util"
import type { EngineRequest } from "@/services/engineService"

const INITIAL_ATTACHMENT_FIELDS = new Set(["attachments", "amanSticker", "passport", "hotelPhoto", "flightPhoto", "invitationLetter", "additionalAttachments", "supportingDocument", "invoiceFile", "invoiceAttachments", "creditCardStatement"])
type AttachmentRecord = { requestId: string; uploadedBy: string; fileName: string; mimeType: string; sizeBytes: number; uploadedAt: string; checksum: string }

export function validInitialRequestStatus(status: string): boolean {
  return status === "new" || status === "draft"
}

export function requiresSubmissionDocuments(module: string): boolean {
  return module === "finance_invoice_payment" || module === "finance_reimbursement" ||
    module === "finance_travel_reimbursement" || module === "travel" || module === "shipping"
}

export function isDocumentDraft(request: Pick<EngineRequest, "module" | "status">): boolean {
  return request.status === "draft" && requiresSubmissionDocuments(request.module)
}

function matchesUploadedAttachment(
  value: unknown,
  requestId: string,
  email: string,
  getAttachment: (id: string) => AttachmentRecord | undefined,
): value is Record<string, unknown> & { id: string } {
  if (!value || typeof value !== "object") return false
  const attachment = value as Record<string, unknown>
  if (typeof attachment.id !== "string") return false
  const stored = getAttachment(attachment.id)
  return Boolean(stored && stored.requestId === requestId && stored.uploadedBy.toLowerCase() === email.toLowerCase() &&
    attachment.name === stored.fileName && attachment.mimeType === stored.mimeType && attachment.sizeBytes === stored.sizeBytes &&
    attachment.uploadedAt === stored.uploadedAt && attachment.checksum === stored.checksum && attachment.uploadedBy === stored.uploadedBy &&
    attachment.url === `/api/requests/${requestId}/attachments/${attachment.id}/download`)
}

export function missingSubmissionDocuments(
  request: Pick<EngineRequest, "id" | "module" | "payload">,
  email: string,
  getAttachment: (id: string) => AttachmentRecord | undefined,
): string[] {
  const payload = request.payload ?? {}
  const uploaded = (value: unknown) => matchesUploadedAttachment(value, request.id, email, getAttachment)
  const list = (value: unknown): unknown[] => Array.isArray(value) ? value : []

  if (request.module === "finance_invoice_payment") {
    const invoices = [...list(payload.invoiceAttachments), payload.invoiceFile]
    return invoices.some(uploaded) ? [] : ["Invoice"]
  }

  const used = new Set<string>()
  const missing: string[] = []
  const requireDocument = (label: string, values: unknown[]) => {
    for (const value of values) {
      if (uploaded(value) && !used.has(value.id)) {
        used.add(value.id)
        return
      }
    }
    missing.push(label)
  }

  if (request.module === "finance_reimbursement" || request.module === "finance_travel_reimbursement") {
    requireDocument("Invoice", [...list(payload.invoiceAttachments), payload.supportingDocument])
    if (typeof payload.paidByPersonalCreditCard !== "boolean") missing.push("Payment method")
    if (payload.paidByPersonalCreditCard === true) requireDocument("Payment evidence", [payload.creditCardStatement])
    if (request.module === "finance_reimbursement" && payload.poOption !== "has_po" && payload.poOption !== "no_po") {
      missing.push("Purchase order option")
    }
  }

  if (request.module === "travel") {
    if (payload.travelType !== "visa_application" && payload.travelType !== "hotel_flight_reservation") return ["Travel type"]
    requireDocument("Passport", [payload.passport])
    if (payload.travelType === "visa_application") requireDocument("Aman sticker", [payload.amanSticker])
    if (payload.needsHrLetter === true) requireDocument("Invitation letter", [payload.invitationLetter])
  }
  if (request.module === "shipping") {
    if (payload.direction !== "sending" && payload.direction !== "receiving") return ["Shipping direction"]
    const files = list(payload.attachments)
    const category = (name: string) => files.filter(file => file && typeof file === "object" && (file as { category?: unknown }).category === name)
    requireDocument("Commercial invoice", category("invoice"))
    if (payload.direction === "receiving") {
      if (payload.importType === "siware_ship") requireDocument("Packing list", category("packing_list"))
      else if (payload.importType === "supplier_ship") requireDocument("Air waybill", category("awb"))
      else missing.push("Import type")
    }
  }
  return missing
}

export function canModifyVisibleRequestAttachments(
  request: Pick<EngineRequest, "requesterEmail" | "status">,
  actor: { role?: string | null; permissions?: string[]; email?: string | null },
  uploadedBy?: string,
): boolean {
  if (actor.role === "Full Access" || actor.permissions?.includes("*") || actor.permissions?.includes("edit_request")) return true

  const email = actor.email?.trim().toLowerCase()
  return Boolean(email && email === request.requesterEmail?.trim().toLowerCase() &&
    (request.status === "new" || request.status === "draft") &&
    (uploadedBy === undefined || email === uploadedBy.trim().toLowerCase()))
}

export function canModifyRequestDetails(existing: EngineRequest, incoming: EngineRequest, actor: { canEdit: boolean; isRequester: boolean; email?: string | null }, getAttachment: (id: string) => AttachmentRecord | undefined): boolean {
  if (isDeepStrictEqual(existing.title, incoming.title) && isDeepStrictEqual(existing.payload, incoming.payload)) return true
  if (actor.canEdit || (actor.isRequester && existing.status === "draft")) return true
  return Boolean(actor.isRequester && actor.email && isInitialAttachmentUpdate(existing, incoming, actor.email, getAttachment))
}

export function isInitialAttachmentUpdate(existing: EngineRequest, incoming: EngineRequest, email: string, getAttachment: (id: string) => AttachmentRecord | undefined): boolean {
  if (existing.status !== "new" || incoming.title !== existing.title) return false
  const before = (existing.payload ?? {}) as Record<string, unknown>
  const after = (incoming.payload ?? {}) as Record<string, unknown>
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (isDeepStrictEqual(before[key], after[key])) continue
    if (!INITIAL_ATTACHMENT_FIELDS.has(key)) return false
    const oldValues = Array.isArray(before[key]) ? before[key] as unknown[] : before[key] == null ? [] : [before[key]]
    if (oldValues.length) return false
    const values = Array.isArray(after[key]) ? after[key] as unknown[] : after[key] == null ? [] : [after[key]]
    if (!values.every(value => matchesUploadedAttachment(value, existing.id, email, getAttachment))) return false
  }
  return true
}
