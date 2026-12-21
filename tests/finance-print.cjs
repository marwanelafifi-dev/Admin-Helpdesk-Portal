const assert = require("node:assert/strict")
const { test } = require("node:test")
const { buildFinanceExpensePrintTable, canPrintFinanceSignatures, printRequestAttachments } = require("jiti")(__filename)("../src/lib/financeRequestPrint")
const { buildRequestPrintHtml } = require("jiti")(__filename)("../src/lib/requestPrint")

test("Finance Team and Full Access can include signature lines on all three Finance forms", () => {
  for (const module of ["finance_invoice_payment", "finance_reimbursement", "finance_travel_reimbursement"]) {
    for (const role of ["Finance Team", "Finance Team - Si-Ware Systems", "Full Access"]) assert.equal(canPrintFinanceSignatures(module, role), true)
    for (const role of ["Requester", "Administration Team", "People Team"]) assert.equal(canPrintFinanceSignatures(module, role), false)
  }
  assert.equal(canPrintFinanceSignatures("hr_letter", "Full Access"), false)
  assert.equal(canPrintFinanceSignatures("travel", "Finance Team"), false)
})

test("the summary lists attachments once and the packet identifies unsupported files", async t => {
  const files = [{ id: "1", name: "receipt.docx" }, { id: "1", name: "duplicate" },
    { id: "2", name: "notes.docx", source: "comment", commentAuthor: "Reviewer" }]
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("fixture", { headers: { "Content-Type": "application/msword" } }))
  const summary = await printRequestAttachments(files, "finance-fixture", false)
  assert.match(summary, /receipt\.docx/)
  assert.match(summary, /Comment attachment · Reviewer/)
  assert.doesNotMatch(summary, /duplicate/)
  assert.equal(fetch.mock.callCount(), 0)
  const packet = await printRequestAttachments(files, "finance-fixture", true)
  assert.equal(fetch.mock.callCount(), 2)
  assert.match(packet, /href="\/api\/requests\/finance-fixture\/comments\/attachments\/2\/open"/)
  assert.match(packet, /Print preview unavailable/)
})

test("printing prepares attachments concurrently while preserving their order and reporting progress", async t => {
  const files = Array.from({ length: 6 }, (_, index) => ({ id: `file-${index}`, name: `Document ${index}` }))
  const progress = []
  let active = 0
  let peak = 0
  const completionOrder = []
  t.mock.method(globalThis, "fetch", async url => {
    const index = Number(url.split("-").at(-1))
    peak = Math.max(peak, ++active)
    await new Promise(resolve => setTimeout(resolve, index === 0 ? 30 : 0))
    active--
    completionOrder.push(index)
    if (index === 2) return new Response(null, { status: 404 })
    return new Response("fixture", { headers: { "Content-Type": "text/plain" } })
  })

  const packet = await printRequestAttachments(files, "request-fixture", true, (completed, total) => {
    progress.push([completed, total])
  })
  assert.equal(peak, 3)
  assert.notEqual(completionOrder[0], 0)
  assert.deepEqual([...packet.matchAll(/<h2>Document (\d)<\/h2>/g)].map(match => Number(match[1])), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(progress, Array.from({ length: 7 }, (_, index) => [index, 6]))
  assert.match(packet, /href="\/api\/requests\/request-fixture\/attachments\/file-2"/)
})

test("print packets embed PNGs even with generic server metadata and identify an unavailable upload", async t => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRMsAAAAASUVORK5CYII=", "base64")
  t.mock.method(globalThis, "fetch", async url => url.endsWith("/missing")
    ? new Response(null, { status: 404 })
    : new Response(png, { headers: { "Content-Type": "application/octet-stream" } }))
  const originalFileReader = Object.getOwnPropertyDescriptor(globalThis, "FileReader")
  Object.defineProperty(globalThis, "FileReader", {
    configurable: true,
    value: class {
      async readAsDataURL(blob) {
        this.result = `data:${blob.type};base64,${Buffer.from(await blob.arrayBuffer()).toString("base64")}`
        this.onload()
      }
    },
  })
  t.after(() => {
    if (originalFileReader) Object.defineProperty(globalThis, "FileReader", originalFileReader)
    else delete globalThis.FileReader
  })

  const packet = await printRequestAttachments([
    { id: "png", name: "TLS Appointment.png" },
    { id: "missing", name: "Missing upload.png" },
  ], "request-fixture", true)
  assert.match(packet, /<img class="attachment-image attachment-photo" src="data:image\/png;base64,[^"]+" alt="TLS Appointment\.png">/)
  assert.match(packet, /class="attachment-preview-fallback" hidden>Print preview unavailable\. <a href="\/api\/requests\/request-fixture\/attachments\/png"/)
  assert.match(packet, /<h2>Missing upload\.png<\/h2><p>Request attachment<\/p><p>Print preview unavailable\. <a href="\/api\/requests\/request-fixture\/attachments\/missing"/)
})

test("reimbursement totals retain the invoice currency and distinct refund currency", () => {
  const html = buildFinanceExpensePrintTable("finance_reimbursement", {
    poOption: "no_po", expenseRows: [{ description: "Expense & tax", invoiceCurrency: "GBP", invoiceAmount: 10, refundCurrency: "EGP", refundAmount: 600 }],
  })
  assert.match(html, /Invoice GBP:<\/strong> 10\.00/)
  assert.match(html, /Refund EGP:<\/strong> 600\.00/)
  assert.match(html, /Expense &amp; tax/)
})

test("request printouts use the same summary before their tables and attachment pages in every portal", () => {
  const note = "A".repeat(120) + " <complete note>"
  const expenseRow = { description: "Workshop supplies", invoiceCurrency: "EGP", invoiceAmount: 70, refundCurrency: "EGP", refundAmount: 70 }
  const fixtures = [
    { module: "shipping" },
    { module: "hr_general" },
    { module: "hr_travel_letter" },
    { module: "finance_invoice_payment", table: "Invoice Details", form: { invoiceRows: [{ supplier: "Workshop", amount: 70, currency: "EGP" }] } },
    { module: "finance_reimbursement", table: "Expense Details", form: { poOption: "no_po", expenseRows: [expenseRow] } },
    { module: "finance_travel_reimbursement", table: "Expense Details", form: { expenseRows: [expenseRow] } },
  ]

  for (const { module, table, form } of fixtures) {
    for (const includeAttachments of [false, true]) {
      const html = buildRequestPrintHtml({
        id: "REQ-42", module, title: "Workshop request", status: "new", requesterName: "Requester", requesterEmail: "requester@example.com",
        createdAt: "2026-12-21T09:00:00Z", updatedAt: "2026-12-21T09:00:00Z",
        payload: { additionalNotes: note, supportingDocument: { name: "Receipt", url: "data:fixture" }, ...form },
      }, {
        origin: "https://portal.example.com", statusLabel: "New", includeSignatures: true, includeAttachments,
        attachmentHtml: includeAttachments ? '<section class="attachment-print-page">Receipt</section>' : "<ul><li>Receipt</li></ul>",
      })
      const expected = ["siware-logo.png", "Workshop request</h1>", "REQ-42</div>", "Printed on:", "Request Information", "requester@example.com", "Request Details", "additional Notes", "A".repeat(120) + " &lt;complete note&gt;"]
      if (table) expected.push(table, "Reviewed by")
      if (includeAttachments) {
        expected.push('<section class="attachment-print-page">Receipt</section>')
        assert.match(html, /<\/div>\s*<section class="attachment-print-page">Receipt<\/section>/)
      }
      else expected.push("<li>Receipt</li>")
      let position = -1
      for (const marker of expected) {
        const next = html.indexOf(marker)
        assert.ok(next > position, `${module}: expected ${marker} in order`)
        position = next
      }
      assert.doesNotMatch(html, /data:fixture|invoice Rows|expense Rows/)
      if (!table) assert.doesNotMatch(html, /Reviewed by/)
    }
  }
})

test("People portal print packets use the HR letter's authorized document route", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 404 }))
  const files = [{ id: "passport-id", name: "Passport.pdf", linkedLetterDocument: "passport" }]
  const packet = await printRequestAttachments(files, "HR-LTR-42", true)
  const url = "/api/requests/HR-LTR-42/hr-letter-documents/passport"
  assert.equal(fetch.mock.calls[0].arguments[0], url)
  assert.ok(packet.includes(`href="${url}"`))
})
