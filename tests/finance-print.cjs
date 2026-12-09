const assert = require("node:assert/strict")
const { test } = require("node:test")
const { buildFinanceExpensePrintTable, canPrintFinanceSignatures, financePrintAttachments } = require("jiti")(__filename)("../src/lib/financeRequestPrint")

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
  const summary = await financePrintAttachments(files, "finance-fixture", false)
  assert.match(summary, /receipt\.docx/)
  assert.match(summary, /Comment attachment · Reviewer/)
  assert.doesNotMatch(summary, /duplicate/)
  assert.equal(fetch.mock.callCount(), 0)
  const packet = await financePrintAttachments(files, "finance-fixture", true)
  assert.equal(fetch.mock.callCount(), 2)
  assert.match(packet, /href="\/api\/requests\/finance-fixture\/attachments\/2"/)
  assert.match(packet, /Print preview unavailable/)
})

test("reimbursement totals retain the invoice currency and distinct refund currency", () => {
  const html = buildFinanceExpensePrintTable("finance_reimbursement", {
    poOption: "no_po", expenseRows: [{ description: "Expense & tax", invoiceCurrency: "GBP", invoiceAmount: 10, refundCurrency: "EGP", refundAmount: 600 }],
  })
  assert.match(html, /Invoice GBP:<\/strong> 10\.00/)
  assert.match(html, /Refund EGP:<\/strong> 600\.00/)
  assert.match(html, /Expense &amp; tax/)
})
