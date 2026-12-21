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
        <table class="expense-table">
          <caption class="section-title" style="text-align:left">Expense Details</caption>
          <thead><tr>${hasPo ? "<th>PO</th>" : ""}<th>Description</th><th>Cost Center</th><th class="amount-cell">Invoice Amount</th><th>Invoice Currency</th><th class="amount-cell">Refund Amount</th><th>Refund Currency</th></tr></thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr><td colspan="${hasPo ? 3 : 2}" class="total-label">Invoice totals by currency</td><td colspan="4"><div class="currency-totals">${invoiceTotalsText}</div></td></tr>
            <tr><td colspan="${hasPo ? 3 : 2}" class="total-label">Refund totals by currency</td><td colspan="4"><div class="currency-totals">${refundTotalsText}</div></td></tr>
          </tfoot>
        </table>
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

async function pngWithMissingMediaType(blob: Blob): Promise<Blob | undefined> {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const header = new Uint8Array(await blob.slice(0, signature.length).arrayBuffer())
  if (!signature.every((byte, index) => header[index] === byte)) return
  return blob.slice(0, blob.size, "image/png")
}

// Browsers do not reliably print their built-in PDF viewer when it is nested
// in an <object> inside a generated print window. Render PDF pages to images
// before opening that window, so the attachment pages are normal printable DOM.
const MAX_PRINTABLE_PDF_BYTES = 20 * 1024 * 1024
const MAX_PRINTABLE_PDF_PAGES = 50
const MAX_CONCURRENT_PRINT_ATTACHMENTS = 3
const ATTACHMENT_DOWNLOAD_TIMEOUT_MS = 30_000
let pdfJsPromise: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null

function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString()
      return pdfjs
    }).catch(error => {
      pdfJsPromise = null
      throw error
    })
  }
  return pdfJsPromise
}

type PdfPrintWorker = InstanceType<Awaited<ReturnType<typeof loadPdfJs>>["PDFWorker"]>

async function renderPdfForPrint(blob: Blob, worker: PdfPrintWorker): Promise<string[]> {
  if (blob.size > MAX_PRINTABLE_PDF_BYTES) {
    throw new Error("PDF is too large to prepare for printing")
  }

  const pdfjs = await loadPdfJs()
  const loadingTask = pdfjs.getDocument({ worker, isEvalSupported: false, data: new Uint8Array(await blob.arrayBuffer()) })
  try {
    const document = await loadingTask.promise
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
      try {
        await page.render({ canvasContext, viewport }).promise
        const image = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => {
            if (blob) resolve(blob)
            else reject(new Error("Could not encode PDF page"))
          }, "image/jpeg", 0.92)
        })
        pages.push(await attachmentDataUrl(image))
      } finally {
        canvas.width = canvas.height = 0
        page.cleanup()
      }
    }
    return pages
  } finally {
    await loadingTask.destroy()
  }
}

export type PrintAttachment = {
  id?: string
  name?: string
  fileName?: string
  url?: string
  mimeType?: string
  source?: string
  commentAuthor?: string
  linkedLetterDocument?: "passport" | "invitation"
}

function looksLikePdf(file: PrintAttachment) {
  return file.mimeType === "application/pdf" || /\.pdf$/i.test(file.name || file.fileName || "")
}

export function preloadPrintPdf(files: PrintAttachment[]) {
  if (files.some(looksLikePdf)) void loadPdfJs().catch(() => undefined)
}

async function fetchPrintAttachment(url: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), ATTACHMENT_DOWNLOAD_TIMEOUT_MS)
  try {
    const response = await fetch(url, { credentials: "same-origin", mode: "same-origin", signal: controller.signal })
    if (!response.ok) throw new Error("File unavailable")
    return await response.blob()
  } finally {
    clearTimeout(timeout)
  }
}

export async function printRequestAttachments(
  files: PrintAttachment[],
  requestId: string,
  renderPages: boolean,
  onProgress?: (completed: number, total: number) => void,
) {
  const seen = new Set<string>()
  const uniqueFiles = files.filter(file => {
    const key = file.id || file.url
    if (key && seen.has(key)) return false
    if (key) seen.add(key)
    return true
  })
  const describe = (file: PrintAttachment) => {
    const name = escapePrintHtml(file.name || file.fileName || "Attachment")
    const heading = file.source === "comment" ? "Comment attachment · " + escapePrintHtml(file.commentAuthor || "Unknown") : "Request attachment"
    return { name, heading }
  }
  if (!uniqueFiles.length) return ""
  if (!renderPages) {
    const items = uniqueFiles.map(file => {
      const { name, heading } = describe(file)
      return `<li>${name} · ${heading}</li>`
    })
    return `<section class="section"><div class="section-title">Attachments</div><ul>${items.join("")}</ul></section>`
  }

  let worker: Promise<PdfPrintWorker> | undefined
  const getWorker = () => worker ??= loadPdfJs().then(pdfjs => {
    const pdfWorker = new pdfjs.PDFWorker()
    void pdfWorker.promise.catch(() => undefined)
    return pdfWorker
  })
  // Start the PDF.js worker while the first attachments are downloading.
  if (uniqueFiles.some(looksLikePdf)) void getWorker().catch(() => undefined)

  async function renderAttachment(file: PrintAttachment) {
    const { name, heading } = describe(file)
    const requestPath = `/api/requests/${encodeURIComponent(requestId)}`
    const root = `${requestPath}/attachments/`
    const storedPath = file.url?.startsWith(root) ? file.url.slice(root.length) : ""
    const attachmentUrl = file.id
      ? file.source === "comment"
        ? `${requestPath}/comments/attachments/${encodeURIComponent(file.id)}/open`
        : root + encodeURIComponent(file.id)
      : /^[\w-]+(?:\/download)?$/.test(storedPath) ? root + storedPath.replace(/\/download$/, "") : undefined
    const url = file.linkedLetterDocument
      ? `${requestPath}/hr-letter-documents/${file.linkedLetterDocument}`
      : attachmentUrl
    const link = url && (file.linkedLetterDocument || !file.url?.startsWith("blob:"))
      ? `<a href="${escapePrintHtml(url)}" target="_blank" rel="noopener noreferrer">Open attachment</a>`
      : ""
    const title = `<h2>${name}</h2><p>${heading}</p>`
    const fallback = `Print preview unavailable. ${link}`
    const image = (src: string, caption?: string) => `<section class="attachment-print-page">${title}${caption ? `<p>${caption}</p>` : ""}<img class="attachment-image${caption ? "" : " attachment-photo"}" src="${escapePrintHtml(src)}" alt="${name}"><p class="attachment-preview-fallback" hidden>${fallback}</p></section>`
    if (link && url) {
      try {
        const blob = await fetchPrintAttachment(url)
        const genericMediaType = !blob.type || blob.type === "application/octet-stream"
        const type = genericMediaType ? file.mimeType : blob.type
        if (type === "application/pdf" || (!type && looksLikePdf(file))) {
          const pages = await renderPdfForPrint(blob, await getWorker())
          return pages.map((page, index) => image(page, `PDF page ${index + 1} of ${pages.length}`)).join("")
        }
        const png = genericMediaType ? await pngWithMissingMediaType(blob) : undefined
        const raster = png ?? (type?.startsWith("image/") ? blob : undefined)
        if (raster) return image(await attachmentDataUrl(raster))
      } catch { /* Keep the filename and authenticated link in the packet. */ }
    }
    return `<section class="attachment-print-page">${title}<p>${fallback}</p></section>`
  }

  const parts = new Array<string>(uniqueFiles.length)
  let nextIndex = 0
  let completed = 0
  onProgress?.(completed, uniqueFiles.length)
  try {
    await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_PRINT_ATTACHMENTS, uniqueFiles.length) }, async () => {
      while (nextIndex < uniqueFiles.length) {
        const index = nextIndex++
        parts[index] = await renderAttachment(uniqueFiles[index])
        onProgress?.(++completed, uniqueFiles.length)
      }
    }))
    return parts.join("")
  } finally {
    if (worker) (await worker.catch(() => undefined))?.destroy()
  }
}
