const assert = require("node:assert/strict")
const { test } = require("node:test")
const { getRequestBackDestination, withRequestReturnTo } = require("jiti")(__filename)("../src/lib/requestNavigation")

const financeRequest = "/departments/finance/requests/FIN-INV-EXAMPLE"
const peopleRequest = "/departments/hr/requests/HR-GEN-EXAMPLE"
const administrationRequest = "/requests/ADM-EXAMPLE"

test("request detail links return to the originating portal page", () => {
  const cases = [
    [financeRequest, "invoices", "/departments/finance/invoices"],
    [financeRequest, "reimbursement", "/departments/finance/reimbursement"],
    [financeRequest, "travel-reimbursement", "/departments/finance/travel-reimbursement"],
    [financeRequest, "departments/finance/all-requests", "/departments/finance/all-requests"],
    [financeRequest, "finance-team-requests", "/departments/finance/team-requests"],
    [financeRequest, "sla-reminders", "/departments/finance/sla-reminders"],
    [financeRequest, "my-requests", "/departments/finance/my-requests"],
    [financeRequest, "dashboard", "/departments/finance"],
    [peopleRequest, "departments/hr/letter", "/departments/hr/letter"],
    [peopleRequest, "people-team-requests", "/departments/hr/team-requests"],
    [peopleRequest, "dashboard", "/departments/hr"],
    [administrationRequest, "shipping-receiving", "/shipping/receiving"],
    [administrationRequest, "dashboard", "/dashboard"],
  ]
  for (const [request, source, expected] of cases) {
    assert.equal(getRequestBackDestination(request, source).href, expected, source)
  }
})

test("notification links carry the previous page, including its query and fragment", () => {
  const returnTo = "/departments/finance/notifications?filter=unread#recent"
  const link = new URL(withRequestReturnTo(financeRequest + "#feedback", returnTo), "https://portal.example.test")
  assert.equal(link.hash, "#feedback")
  assert.deepEqual(getRequestBackDestination(link.pathname, null, link.searchParams.get("returnTo")), {
    href: returnTo, label: "Back to Finance Notifications",
  })
  assert.equal(withRequestReturnTo("/announcements#example", returnTo), "/announcements#example")
  assert.equal(withRequestReturnTo(peopleRequest, returnTo), peopleRequest)
})

test("direct links and invalid return targets fall back inside the current portal", () => {
  assert.equal(getRequestBackDestination(financeRequest, null).href, "/departments/finance/my-requests")
  assert.equal(getRequestBackDestination(peopleRequest, null).href, "/departments/hr/my-requests")
  assert.equal(getRequestBackDestination(administrationRequest, null).href, "/requests")
  for (const returnTo of ["/requests", peopleRequest, "//example.test", "/\\[", "https://example.test/"]) {
    assert.equal(getRequestBackDestination(financeRequest, "all-requests", returnTo).href, "/departments/finance/my-requests")
  }
  assert.equal(getRequestBackDestination(financeRequest, "constructor").href, "/departments/finance/my-requests")
})
