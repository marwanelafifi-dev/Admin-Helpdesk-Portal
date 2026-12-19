const assert = require("node:assert/strict")
const { test } = require("node:test")
const { buildFinanceExpensePrintTable, canPrintFinanceSignatures, printRequestAttachments } = require("jiti")(__filename)("../src/lib/financeRequestPrint")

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

test("reimbursement totals retain the invoice currency and distinct refund currency", () => {
  const html = buildFinanceExpensePrintTable("finance_reimbursement", {
    poOption: "no_po", expenseRows: [{ description: "Expense & tax", invoiceCurrency: "GBP", invoiceAmount: 10, refundCurrency: "EGP", refundAmount: 600 }],
  })
  assert.match(html, /Invoice GBP:<\/strong> 10\.00/)
  assert.match(html, /Refund EGP:<\/strong> 600\.00/)
  assert.match(html, /Expense &amp; tax/)
})
