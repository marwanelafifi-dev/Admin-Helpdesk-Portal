import { functionForModule, roleToFunctionId } from "./functionRegistry"

export function canPrintFinanceSignatures(module: string, role?: string | null) {
  return functionForModule(module) === "finance" && (role === "Full Access" || roleToFunctionId(role) === "finance")
}

const FINANCE_TABLE_CURRENCIES = ["USD", "EUR", "EGP"] as const

export function escapePrintHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
}

function printAmount(value: unknown): string {
  const amount = Number(value)
  return (Number.isFinite(amount) ? amount : 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function financeExpenseTotals(payload: Record<string, any>, rows: Array<Record<string, any>>) {
  const savedTotals = payload.poOption !== undefined ? payload.refundTotalsByCurrency ?? payload.totalsByCurrency : payload.totalsByCurrency
  const saved = savedTotals && typeof savedTotals === "object"
    ? savedTotals as Record<string, unknown>
    : {}

  return Object.fromEntries(FINANCE_TABLE_CURRENCIES.map((currency) => {
    const calculated = rows.reduce((sum, row) => {
      if (payload.poOption !== undefined) {
        const refundCurrency = row.refundCurrency ?? row.currency
        const refundAmount = row.refundAmount ?? row.amount
        return sum + (refundCurrency === currency && Number.isFinite(Number(refundAmount)) ? Number(refundAmount) : 0)
      }
      const legacyCurrency = Number(row.usdAmount ?? 0) > 0 ? "USD" : Number(row.eurAmount ?? 0) > 0 ? "EUR" : "EGP"
      const refundCurrency = row.refundCurrency ?? row.invoiceCurrency ?? legacyCurrency
      const refundAmount = row.refundAmount ?? row[`${legacyCurrency.toLowerCase()}Amount`]
      return sum + (refundCurrency === currency && Number.isFinite(Number(refundAmount)) ? Number(refundAmount) : 0)
    }, 0)
    // Row values are the source of truth. Saved totals may belong to an
    // older version of the form and can be stale after an edit.
    if (calculated !== 0) return [currency, calculated]
    const hasCurrencyColumn = rows.some((row) => payload.poOption !== undefined
      ? row.refundCurrency === currency || row.currency === currency
      : row.refundCurrency === currency || row.invoiceCurrency === currency || Object.prototype.hasOwnProperty.call(row, `${currency.toLowerCase()}Amount`))
    if (hasCurrencyColumn) return [currency, 0]
    const savedValue = Number(saved[currency])
    return [currency, Number.isFinite(savedValue) ? savedValue : 0]
  })) as Record<(typeof FINANCE_TABLE_CURRENCIES)[number], number>
}

export function buildFinanceExpensePrintTable(module: string, payload: Record<string, any>): string {
  if (module === "finance_invoice_payment") {
    const rows = Array.isArray(payload.invoiceRows) && payload.invoiceRows.length > 0
      ? payload.invoiceRows as Array<Record<string, any>>
      : [{ supplier: payload.supplier, poNumber: Array.isArray(payload.poNumbers) ? payload.poNumbers.join(", ") : "", otherDescription: payload.otherDetails, amount: payload.amount, currency: payload.currency, paymentTerms: payload.paymentTerms, paymentMethod: payload.paymentMethod }]
    const totals = rows.reduce<Record<string, number>>((result, row) => {
      const currency = String(row.currency ?? "USD")
      result[currency] = (result[currency] ?? 0) + (Number.isFinite(Number(row.amount)) ? Number(row.amount) : 0)
      return result
    }, {})
    const isPo = payload.poOrContract === "po"
    const isOther = payload.poOrContract === "other"
    const body = rows.map((row) => `<tr><td>${escapePrintHtml((row.supplier === "Other" && row.supplierName) || row.supplier || "—")}</td>${isPo ? `<td>${escapePrintHtml(row.poNumber || "—")}</td>` : ""}${isOther ? `<td>${escapePrintHtml(row.otherDescription || "—")}</td>` : ""}<td class="amount-cell">${printAmount(row.amount)}</td><td>${escapePrintHtml(row.currency || "—")}</td><td>${escapePrintHtml(row.paymentMethod || "—")}</td></tr>`).join("")
    const totalCells = Object.entries(totals).map(([currency, amount]) => `<span><strong>${escapePrintHtml(currency)}:</strong> ${printAmount(amount)}</span>`).join("")
    return `<div class="section expense-section"><div class="section-title">Invoice Details</div><table class="expense-table"><thead><tr><th>Supplier</th>${isPo ? "<th>PO Number</th>" : ""}${isOther ? "<th>Description</th>" : ""}<th class="amount-cell">Invoice Amount</th><th>Currency</th><th>Payment Method</th></tr></thead><tbody>${body}</tbody><tfoot><tr><td colspan="${isPo || isOther ? 2 : 1}" class="total-label">Amount totals by currency</td><td colspan="3"><div class="currency-totals">${totalCells}</div></td></tr></tfoot></table></div>`
  }

  if (!Array.isArray(payload.expenseRows) || payload.expenseRows.length === 0) return ""

  const rows = payload.expenseRows as Array<Record<string, any>>
  const totals = financeExpenseTotals(payload, rows)

  if (module === "finance_reimbursement") {
    const hasPo = payload.poOption === "has_po"
    const savedInvoiceTotals = payload.invoiceTotalsByCurrency && typeof payload.invoiceTotalsByCurrency === "object"
      ? payload.invoiceTotalsByCurrency as Record<string, unknown>
      : {}
    const invoiceCurrencies = [...new Set([...FINANCE_TABLE_CURRENCIES, ...Object.keys(savedInvoiceTotals), ...rows.map(row => String(row.invoiceCurrency ?? row.currency ?? "")).filter(Boolean)])]
    const invoiceTotals = Object.fromEntries(invoiceCurrencies.map((currency) => {
      const calculated = rows.reduce((sum, row) => {
        const invoiceCurrency = row.invoiceCurrency ?? row.currency
        const invoiceAmount = row.invoiceAmount ?? row.amount
        return sum + (invoiceCurrency === currency && Number.isFinite(Number(invoiceAmount)) ? Number(invoiceAmount) : 0)
      }, 0)
      if (calculated !== 0) return [currency, calculated]
      const hasCurrencyColumn = rows.some((row) => row.invoiceCurrency === currency || row.currency === currency)
      if (hasCurrencyColumn) return [currency, 0]
      const savedValue = Number(savedInvoiceTotals[currency])
      return [currency, Number.isFinite(savedValue) ? savedValue : 0]
    }))
    const body = rows.map((row) => `
      <tr>
        ${hasPo ? `<td>${escapePrintHtml(row.po || "—")}</td>` : ""}
        <td>${escapePrintHtml(row.description || "—")}</td>
        <td>${escapePrintHtml(row.costCenter || "—")}</td>
        <td class="amount-cell">${printAmount(row.invoiceAmount ?? row.amount)}</td>
        <td>${escapePrintHtml(row.invoiceCurrency ?? row.currency ?? "—")}</td>
        <td class="amount-cell">${printAmount(row.refundAmount ?? row.amount)}</td>
        <td>${escapePrintHtml(row.refundCurrency ?? row.currency ?? "—")}</td>
      </tr>
    `).join("")
    const invoiceTotalsText = invoiceCurrencies
      .map((currency) => `<span><strong>Invoice ${escapePrintHtml(currency)}:</strong> ${printAmount(invoiceTotals[currency])}</span>`)
      .join("")
    const refundTotalsText = FINANCE_TABLE_CURRENCIES
      .map((currency) => `<span><strong>Refund ${currency}:</strong> ${printAmount(totals[currency])}</span>`)
      .join("")

    return `
      <div class="section expense-section">
        <div class="section-title">Expense Details</div>
        <table class="expense-table">
          <thead><tr>${hasPo ? "<th>PO</th>" : ""}<th>Description</th><th>Cost Center</th><th class="amount-cell">Invoice Amount</th><th>Invoice Currency</th><th class="amount-cell">Refund Amount</th><th>Refund Currency</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr><td colspan="${hasPo ? 3 : 2}" class="total-label">Invoice totals by currency</td><td colspan="4"><div class="currency-totals">${invoiceTotalsText}</div></td></tr>
            <tr><td colspan="${hasPo ? 3 : 2}" class="total-label">Refund totals by currency</td><td colspan="4"><div class="currency-totals">${refundTotalsText}</div></td></tr>
          </tfoot>
        </table>
      </div>
    `
  }

  if (module === "finance_travel_reimbursement") {
    const body = rows.map((row) => {
      const description = row.description === "Others" ? row.otherDescription || "Others" : row.description || "—"
      const legacyCurrency = Number(row.usdAmount ?? 0) > 0 ? "USD" : Number(row.eurAmount ?? 0) > 0 ? "EUR" : "EGP"
      const legacyAmount = row[`${legacyCurrency.toLowerCase()}Amount`]
      return `
        <tr>
          <td>${escapePrintHtml(description)}</td>
          <td class="amount-cell">${printAmount(row.invoiceAmount ?? legacyAmount)}</td>
          <td>${escapePrintHtml(row.invoiceCurrency || legacyCurrency)}</td>
          <td class="amount-cell">${printAmount(row.refundAmount ?? legacyAmount)}</td>
          <td class="center-cell">${escapePrintHtml(row.refundCurrency || legacyCurrency)}</td>
        </tr>
      `
    }).join("")

    return `
      <div class="section expense-section">
        <div class="section-title">Expense Details</div>
        <table class="expense-table">
          <thead><tr><th>Description</th><th class="amount-cell">Invoice Amount</th><th>Invoice Currency</th><th class="amount-cell">Refund Amount</th><th class="center-cell">Refund Currency</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot><tr><td class="total-label">Refund total by currency</td><td colspan="4"><div class="currency-totals">${FINANCE_TABLE_CURRENCIES.map((currency) => `<span><strong>${currency}:</strong> ${printAmount(totals[currency])}</span>`).join("")}</div></td></tr></tfoot>
        </table>
      </div>
    `
  }

  return ""
}

export function isPrintAttachmentField(key: string, value?: unknown): boolean {
  const values = Array.isArray(value) ? value : [value]
  const hasAttachmentMetadata = values.some((item) => {
    if (!item || typeof item !== "object") return false
    const file = item as Record<string, unknown>
    return typeof (file.name ?? file.fileName) === "string" && typeof file.url === "string"
  })
  if (key === "attachments" || key === "additionalAttachments") return true
  if (key.toLowerCase().includes("attachment")) return true
  return ["supportingDocument", "creditCardStatement", "reimbursementForm", "invoiceFile", "travelRequestForm", "passport", "amanSticker", "visaDocument", "flightPhoto", "hotelPhoto", "invitationLetter"].includes(key)
    || hasAttachmentMetadata
}

function attachmentDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// Browsers do not reliably print their built-in PDF viewer when it is nested
// in an <object> inside a generated print window. Render PDF pages to images
// before opening that window, so the attachment pages are normal printable DOM.
const MAX_PRINTABLE_PDF_BYTES = 20 * 1024 * 1024
const MAX_PRINTABLE_PDF_PAGES = 50
let pdfJsPromise: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null

function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString()
      return pdfjs
    })
  }
  return pdfJsPromise
}

async function renderPdfForPrint(blob: Blob): Promise<string[]> {
  if (blob.size > MAX_PRINTABLE_PDF_BYTES) {
    throw new Error("PDF is too large to prepare for printing")
  }

  const pdfjs = await loadPdfJs()
  const loadingTask = pdfjs.getDocument({ isEvalSupported: false, data: new Uint8Array(await blob.arrayBuffer()) })
  const document = await loadingTask.promise
  try {
    if (document.numPages > MAX_PRINTABLE_PDF_PAGES) {
      throw new Error("PDF has too many pages to prepare for printing")
    }

    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1.4 })
      const canvas = window.document.createElement("canvas")
      if (viewport.width * viewport.height > 16_000_000) throw new Error("PDF page is too large to print")
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const canvasContext = canvas.getContext("2d")
      if (!canvasContext) throw new Error("Could not prepare PDF page")
      await page.render({ canvasContext, viewport }).promise
      pages.push(canvas.toDataURL("image/jpeg", 0.92))
      // PDF page rasterisation happens in this tab's renderer. Yield between
      // pages so the request page remains responsive while a large attachment
      // printout is prepared in the background.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0))
    }
    return pages
  } finally {
    await loadingTask.destroy()
  }
}

type PrintAttachment = { id?: string; name?: string; fileName?: string; url?: string; mimeType?: string; source?: string; commentAuthor?: string }

export async function financePrintAttachments(files: PrintAttachment[], requestId: string, renderPages: boolean) {
  const parts: string[] = []
  const seen = new Set<string>()
  for (const file of files) {
    const key = file.id || file.url
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    const name = escapePrintHtml(file.name || file.fileName || "Attachment")
    const heading = file.source === "comment" ? "Comment attachment · " + escapePrintHtml(file.commentAuthor || "Unknown") : "Request attachment"
    const root = `/api/requests/${encodeURIComponent(requestId)}/attachments/`
    const url = file.id ? root + encodeURIComponent(file.id) : file.url?.startsWith(root) ? file.url : undefined
    const link = url && !file.url?.startsWith("blob:") ? `<a href="${escapePrintHtml(url)}" target="_blank" rel="noopener noreferrer">Open attachment</a>` : ""
    if (!renderPages) {
      parts.push(`<li>${name} · ${heading}</li>`)
      continue
    }
    const title = `<h2>${name}</h2><p>${heading}</p>`
    const image = (src: string, caption: string) => `<section class="attachment-print-page">${title}<p>${caption}</p><img class="attachment-image" src="${escapePrintHtml(src)}" alt="${name}"></section>`
    if (link && url) {
      try {
        const response = await fetch(url, { credentials: "same-origin", mode: "same-origin" })
        if (!response.ok) throw new Error("File unavailable")
        const blob = await response.blob()
        const type = blob.type === "application/octet-stream" ? file.mimeType : blob.type || file.mimeType
        if (type === "application/pdf" || (!type && /\.pdf$/i.test(file.name || ""))) {
          const pages = await renderPdfForPrint(blob)
          pages.forEach((page, index) => parts.push(image(page, `PDF page ${index + 1} of ${pages.length}`)))
          continue
        }
        if (type?.startsWith("image/")) {
          parts.push(image(await attachmentDataUrl(blob), ""))
          continue
        }
      } catch { /* Keep the filename and authenticated link in the packet. */ }
    }
    parts.push(`<section class="attachment-print-page">${title}<p>Print preview unavailable. ${link}</p></section>`)
  }
  if (renderPages || !parts.length) return parts.join("")
  return `<section class="section"><div class="section-title">Attachments</div><ul>${parts.join("")}</ul></section>`
}
