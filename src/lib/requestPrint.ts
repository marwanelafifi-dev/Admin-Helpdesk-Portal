import { buildFinanceExpensePrintTable, escapePrintHtml, isPrintAttachmentField } from "./financeRequestPrint"
import { functionForModule } from "./functionRegistry"
import { fmtDateTime } from "./utils"

export interface PrintableRequest {
  id: string
  title: string
  module: string
  status: string
  description?: string
  payload: Record<string, unknown>
  requesterName?: string
  requesterEmail?: string
  assignedToName?: string | null
  assignedToEmail?: string | null
  createdAt: string
  updatedAt: string
  ccEmails?: string[]
  adminCc?: string[]
}

export function buildRequestPrintHtml(request: PrintableRequest, { statusLabel, origin, includeSignatures, includeAttachments, attachmentHtml, descriptionHtml }: {
  statusLabel: string
  origin: string
  includeSignatures: boolean
  includeAttachments: boolean
  attachmentHtml: string
  // Markup copied from the ReactMarkdown description rendered on the request page.
  descriptionHtml?: string
}) {
  const financeRequest = functionForModule(request.module) === "finance"
  const expenseTable = financeRequest ? buildFinanceExpensePrintTable(request.module, request.payload) : ""
  const signatures = financeRequest && includeSignatures ? '<div class="finance-print-signatures"><span>Reviewed by <i></i></span><span>Approved by <i></i></span></div>' : ""
  const moduleLabel = request.module.charAt(0).toUpperCase() + request.module.slice(1)
  const requesterInfo = request.requesterName && request.requesterEmail
    ? `${request.requesterName} (${request.requesterEmail})`
    : request.requesterName || request.requesterEmail || "Not specified"
  const assigneeInfo = request.assignedToName
    ? `${request.assignedToName}${request.assignedToEmail ? ` (${request.assignedToEmail})` : ""}`
    : "Unassigned"
  const ccList = request.ccEmails?.join(", ") || "None"
  const adminCcList = request.adminCc?.join(", ") || "None"

  const details = Object.entries(request.payload)
    .filter(([key, value]) =>
      value !== null && value !== undefined && value !== ""
      && !(Array.isArray(value) && value.length === 0)
      && !["ccEmails", "adminCc"].includes(key)
      && !(key === "description" && request.description)
      && !isPrintAttachmentField(key, value)
      && !(expenseTable && ["expenseRows", "invoiceRows", "totalsByCurrency", "invoiceTotalsByCurrency", "refundTotalsByCurrency"].includes(key))
    )
    .map(([key, value]) => {
      const label = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ")
      const displayValue = Array.isArray(value) && value.every(item => typeof item !== "object")
        ? value.join(", ")
        : typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)
      return `<div class="detail-item">
        <div class="detail-label">${escapePrintHtml(label)}</div>
        <div class="detail-value">${escapePrintHtml(displayValue)}</div>
      </div>`
    })
    .join("")

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="UTF-8">
    <base href="${escapePrintHtml(origin)}/">
    <title>${escapePrintHtml(request.title)} - ${escapePrintHtml(request.id)}</title>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { height: 100%; }
      body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1f2937; line-height: 1.5; }
      .container { max-width: 900px; margin: 0 auto; padding: 30px 20px; display: flex; flex-direction: column; min-height: 100%; }
      .logo-section { text-align: center; margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px solid #e5e7eb; }
      .logo-section img { height: 40px; width: auto; }
      .header { border-bottom: 3px solid #2563eb; margin-bottom: 20px; padding-bottom: 15px; }
      .header h1 { font-size: 24px; margin-bottom: 6px; }
      .header .meta { display: flex; gap: 4px 20px; flex-wrap: wrap; font-size: 13px; color: #6b7280; }
      .print-date { white-space: nowrap; }
      .badge { display: inline-block; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 600; }
      .badge.new { background-color: #dbeafe; color: #0c4a6e; }
      .badge.in_progress { background-color: #bfdbfe; color: #1e40af; }
      .badge.completed { background-color: #d1fae5; color: #065f46; }
      .badge.cancelled { background-color: #fee2e2; color: #7f1d1d; }
      .badge.delivered { background-color: #dcfce7; color: #166534; }
      .badge.awaiting_approval { background-color: #fed7aa; color: #92400e; }
      .content { flex: 1; }
      .section { margin-bottom: 18px; page-break-inside: avoid; }
      .section-title { font-size: 12px; font-weight: 700; color: #374151; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; }
      .details-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; }
      .detail-item { page-break-inside: avoid; }
      .detail-label { font-size: 11px; color: #6b7280; text-transform: uppercase; font-weight: 600; margin-bottom: 3px; }
      .detail-value { font-size: 13px; color: #1f2937; font-weight: 500; white-space: pre-wrap; overflow-wrap: anywhere; }
      .description-box { background-color: #f9fafb; padding: 12px; border-radius: 6px; border-left: 3px solid #2563eb; font-size: 13px; white-space: pre-wrap; overflow-wrap: anywhere; }
      .description-box ol { padding-left: 18px; }
      .description-box p + p { margin-top: 0.5em; }
      .description-box img { max-width: 100%; }
      ul { padding-left: 18px; }
      .expense-table { width: 100%; border-collapse: collapse; font-size: 12px; }
      .expense-table th, .expense-table td { padding: 6px; border: 1px solid #cbd5e1; text-align: left; }
      .expense-table .amount-cell { text-align: right; }
      .expense-table tfoot, .currency-totals { font-weight: 700; }
      .currency-totals span { display: inline-block; margin-right: 1em; }
      .finance-print-signatures { display: flex; gap: 32px; padding: 20px 0; break-inside: avoid; }
      .finance-print-signatures span { flex: 1; display: flex; gap: 8px; font-weight: 600; }
      .finance-print-signatures i { flex: 1; border-bottom: 1px solid; }
      .attachment-print-page { break-before: page; }
      .attachment-image { display: block; max-width: 100%; max-height: 215mm; object-fit: contain; }
      .attachment-photo { width: 100%; height: auto; object-position: top center; }
      @media print {
        .section.expense-section, .section.request-details { break-inside: auto; }
        tr { break-inside: avoid; }
        html, body { height: auto; margin: 0; padding: 0; }
        body { background: white; }
        .container { display: block; min-height: 0; padding: 15px; margin: 0; }
        .header { break-inside: avoid; }
        .section { page-break-inside: avoid; }
        .detail-item { page-break-inside: avoid; }
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="logo-section">
        <img src="/siware-logo.png" alt="Si-Ware Systems" style="max-height: 50px;">
      </div>

      <div class="header">
        <h1>${escapePrintHtml(request.title)}</h1>
        <div class="meta">
          <div><strong>Request ID:</strong> ${escapePrintHtml(request.id)}</div>
          <div><strong>Module:</strong> ${escapePrintHtml(moduleLabel)}</div>
          <div><strong>Status:</strong> <span class="badge ${escapePrintHtml(request.status)}">${escapePrintHtml(statusLabel)}</span></div>
          <div class="print-date"><strong>Printed on:</strong> ${escapePrintHtml(fmtDateTime(new Date().toISOString()))}</div>
        </div>
      </div>

      <div class="content">
      <div class="section">
        <div class="section-title">Request Information</div>
        <div class="details-grid">
          <div class="detail-item">
            <div class="detail-label">Requester</div>
            <div class="detail-value">${escapePrintHtml(requesterInfo)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Created</div>
            <div class="detail-value">${fmtDateTime(request.createdAt)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Last Updated</div>
            <div class="detail-value">${fmtDateTime(request.updatedAt)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Assigned To</div>
            <div class="detail-value">${escapePrintHtml(assigneeInfo)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">CC Recipients</div>
            <div class="detail-value">${escapePrintHtml(ccList)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Admin CC</div>
            <div class="detail-value">${escapePrintHtml(adminCcList)}</div>
          </div>
        </div>
      </div>

      ${request.description ? `
        <div class="section">
          <div class="section-title">Description</div>
          <div class="description-box">${descriptionHtml ?? escapePrintHtml(request.description)}</div>
        </div>
      ` : ""}

      ${details ? `
        <div class="section request-details">
          <div class="section-title">Request Details</div>
          <div class="details-grid">${details}</div>
        </div>
      ` : ""}
      ${expenseTable}
      ${signatures}
      ${includeAttachments ? "" : attachmentHtml}
      </div>

      ${includeAttachments ? attachmentHtml : ""}
    </div>
  </body>
  </html>
`
}
