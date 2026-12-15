import { test } from "node:test"
import assert from "node:assert/strict"
import { canModifyRequestDetails, canModifyVisibleRequestAttachments, isDocumentDraft, isInitialAttachmentUpdate, missingSubmissionDocuments, validInitialRequestStatus } from "../src/lib/requestWritePolicy.ts"
import { hasStartedApproval, isProcessingStatus, managerApprovalDate } from "../src/lib/approvalRules.ts"

const existing = { id: "REQ-1", status: "new", title: "Original", payload: { amount: 20, attachments: [] } }
const stored = { requestId: "REQ-1", uploadedBy: "user@example.com", fileName: "invoice.pdf", mimeType: "application/pdf", sizeBytes: 12, uploadedAt: "2026-01-01", checksum: "abc" }
const file = { id: "a1", name: stored.fileName, mimeType: stored.mimeType, sizeBytes: stored.sizeBytes, uploadedAt: stored.uploadedAt, checksum: stored.checksum, uploadedBy: stored.uploadedBy, url: "/api/requests/REQ-1/attachments/a1/download" }
const lookup = (id) => id === "a1" ? stored : undefined
const update = (payload) => ({ ...existing, payload })

test("new requests cannot start in an advanced state", () => {
  assert.equal(validInitialRequestStatus("new"), true)
  assert.equal(validInitialRequestStatus("draft"), true)
  for (const status of ["in_progress", "awaiting_approval", "completed", "delivered", "cancelled"]) assert.equal(validInitialRequestStatus(status), false)
})

test("requester can attach their own uploaded file to a new request", () => {
  assert.equal(isInitialAttachmentUpdate(existing, update({ amount: 20, attachments: [file] }), "USER@example.com", lookup), true)
})

test("an invoice requester can save both the primary and multi-invoice references", () => {
  const invoice = { ...existing, module: "finance_invoice_payment", payload: { amount: 20 } }
  const savedFiles = { ...invoice, payload: { amount: 20, invoiceFile: file, invoiceAttachments: [file], additionalAttachments: [] } }
  assert.equal(canModifyRequestDetails(invoice, savedFiles, { canEdit: false, isRequester: true, email: stored.uploadedBy }, lookup), true)
})

test("viewers cannot manage files on someone else's request", () => {
  const request = { ...existing, requesterEmail: stored.uploadedBy }
  assert.equal(canModifyVisibleRequestAttachments(request, { email: "viewer@example.com", permissions: ["read"] }), false)
  assert.equal(canModifyVisibleRequestAttachments(request, { email: stored.uploadedBy }, stored.uploadedBy), true)
  assert.equal(canModifyVisibleRequestAttachments(request, { email: stored.uploadedBy }, "staff@example.com"), false)
  assert.equal(canModifyVisibleRequestAttachments({ ...request, status: "completed" }, { email: stored.uploadedBy }), false)
  assert.equal(canModifyVisibleRequestAttachments(request, { email: "staff@example.com", permissions: ["edit_request"] }), true)
})

test("a Finance approval stays locked through later status changes", () => {
  assert.equal(hasStartedApproval({ status: "new" }), false)
  assert.equal(hasStartedApproval({ status: "awaiting_approval" }), true)
  assert.equal(hasStartedApproval({ status: "new", statusHistory: [{ status: "awaiting_approval" }] }), true)
  assert.equal(hasStartedApproval({ status: "completed", statusHistory: [{ comment: "Approved by Selected Approver" }] }), true)
})

test("protected processing statuses require an actual non-requester approval entry", () => {
  for (const status of ["in_progress", "on_hold", "in_customs", "in_transit", "delivered", "completed"]) {
    assert.equal(isProcessingStatus(status), true)
  }
  for (const status of ["draft", "new", "awaiting_approval", "cancelled"]) {
    assert.equal(isProcessingStatus(status), false)
  }
  const request = { requesterEmail: "employee@example.com", statusHistory: [{ status: "awaiting_approval" }] }
  const approval = { status: "in_progress", changedBy: "manager@example.com", changedAt: "2026-08-01T10:00:00Z", comment: "Approved by Authorized Manager" }
  assert.equal(managerApprovalDate({ ...request, statusHistory: [...request.statusHistory, approval] }), approval.changedAt)
  assert.equal(managerApprovalDate({ ...request, statusHistory: [...request.statusHistory, { ...approval, comment: "Manager has not approved yet" }] }), undefined)
  assert.equal(managerApprovalDate({ ...request, statusHistory: [{ ...approval, changedBy: "employee+portal@example.com" }] }), undefined)
})

test("attachment updates cannot change request details or use another user's file", () => {
  assert.equal(isInitialAttachmentUpdate(existing, update({ amount: 21, attachments: [file] }), "user@example.com", lookup), false)
  assert.equal(isInitialAttachmentUpdate(existing, { ...update({ amount: 20, attachments: [file] }), title: "Changed" }, "user@example.com", lookup), false)
  assert.equal(isInitialAttachmentUpdate(existing, update({ amount: 20, attachments: [file] }), "other@example.com", lookup), false)
  assert.equal(isInitialAttachmentUpdate(existing, update({ amount: 20, attachments: [{ ...file, url: "https://example.com" }] }), "user@example.com", lookup), false)
  assert.equal(isInitialAttachmentUpdate({ ...existing, status: "awaiting_approval" }, update({ amount: 20, attachments: [file] }), "user@example.com", lookup), false)
})

test("read access alone cannot change details; editors and draft owners can", () => {
  const altered = update({ amount: 500, attachments: [] })
  assert.equal(canModifyRequestDetails(existing, altered, { canEdit: false, isRequester: false, email: "reader@example.com" }, lookup), false)
  assert.equal(canModifyRequestDetails(existing, altered, { canEdit: false, isRequester: true, email: "user@example.com" }, lookup), false)
  assert.equal(canModifyRequestDetails(existing, altered, { canEdit: true, isRequester: false }, lookup), true)
  assert.equal(canModifyRequestDetails({ ...existing, status: "draft" }, altered, { canEdit: false, isRequester: true }, lookup), true)
  assert.equal(canModifyRequestDetails(existing, update({ amount: 20, attachments: [file] }), { canEdit: false, isRequester: false, email: "user@example.com" }, lookup), false)
})

test("invoice submission waits for a persisted invoice on its own draft", () => {
  const draft = { id: existing.id, module: "finance_invoice_payment", status: "draft", payload: { invoiceAttachments: [file] } }
  assert.equal(isDocumentDraft(draft), true)
  assert.equal(isDocumentDraft({ ...draft, status: "new" }), false)
  assert.equal(isDocumentDraft({ ...draft, module: "general" }), false)
  assert.deepEqual(missingSubmissionDocuments(draft, stored.uploadedBy, lookup), [])
  assert.deepEqual(missingSubmissionDocuments(draft, stored.uploadedBy, () => undefined), ["Invoice"])
  assert.deepEqual(missingSubmissionDocuments({ ...draft, id: "REQ-2" }, stored.uploadedBy, lookup), ["Invoice"])
})

test("both reimbursements require their own persisted invoice and separate card evidence when applicable", () => {
  const payment = { ...file, id: "a2", url: "/api/requests/REQ-1/attachments/a2/download" }
  const findFile = id => id === "a2" ? stored : lookup(id)
  for (const module of ["finance_reimbursement", "finance_travel_reimbursement"]) {
    const draft = { id: existing.id, module, status: "draft", payload: {} }
    const missing = payload => missingSubmissionDocuments({ ...draft, payload: { poOption: "no_po", ...payload } }, stored.uploadedBy, findFile)
    assert.equal(isDocumentDraft(draft), true)
    assert.deepEqual(missing({ invoiceAttachments: [], paidByPersonalCreditCard: false }), ["Invoice"])
    assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: false }), [])
    assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: true }), ["Payment evidence"])
    assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: true, creditCardStatement: file }), ["Payment evidence"])
    assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: true, creditCardStatement: payment }), [])
    assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: "yes" }), ["Payment method"])
    if (module === "finance_reimbursement") {
      assert.deepEqual(missing({ invoiceAttachments: [file], paidByPersonalCreditCard: false, poOption: undefined }), ["Purchase order option"])
    }
  }
})

test("travel and shipping verify the documents required for the selected form type", () => {
  const other = { ...file, id: "a2", url: "/api/requests/REQ-1/attachments/a2/download" }
  const findFile = id => id === "a2" ? stored : lookup(id)
  const missing = (module, payload) => missingSubmissionDocuments({ id: existing.id, module, payload }, stored.uploadedBy, findFile)

  assert.deepEqual(missing("travel", { travelType: "hotel_flight_reservation", passport: file }), [])
  assert.deepEqual(missing("travel", { travelType: "visa_application", passport: file, needsHrLetter: true }), ["Aman sticker", "Invitation letter"])
  assert.deepEqual(missing("travel", { travelType: "hotel_flight_reservation", passport: file, needsHrLetter: true, invitationLetter: other }), [])

  const invoice = { ...file, category: "invoice" }
  const packingList = { ...other, category: "packing_list" }
  const waybill = { ...other, category: "awb" }
  assert.deepEqual(missing("shipping", { direction: "sending", attachments: [invoice] }), [])
  assert.deepEqual(missing("shipping", { direction: "receiving", importType: "siware_ship", attachments: [invoice, packingList] }), [])
  assert.deepEqual(missing("shipping", { direction: "receiving", importType: "supplier_ship", attachments: [invoice, packingList] }), ["Air waybill"])
  assert.deepEqual(missing("shipping", { direction: "receiving", importType: "supplier_ship", attachments: [invoice, waybill] }), [])
})
