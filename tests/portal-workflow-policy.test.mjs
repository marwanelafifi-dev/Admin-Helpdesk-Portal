import { test } from "node:test"
import assert from "node:assert/strict"
import { isSessionRevoked } from "../src/lib/sessionRevocation.ts"
import { compareInvoiceTotals, invoiceCurrencyTotals } from "../src/lib/invoiceCurrencyTotals.ts"
import { canCreateHrTravelLetter, linkedTravelLetterDocument } from "../src/lib/hrTravelLetterPolicy.ts"

test("a force sign-out cuts off old sessions and allows a subsequent sign-in in the same second", () => {
  const cutoff = 1_800_000_000.250
  assert.equal(isSessionRevoked(1_800_000_000, cutoff), true)
  assert.equal(isSessionRevoked(cutoff, cutoff), true)
  assert.equal(isSessionRevoked(undefined, cutoff), true)
  assert.equal(isSessionRevoked(1_800_000_000.300, cutoff), false)
  assert.equal(isSessionRevoked(1_800_000_000, 0), false)
})

test("invoice totals use the currencies of the actual rows, including previously saved mixed requests", () => {
  const mixed = invoiceCurrencyTotals({
    amount: 275, currency: "USD",
    invoiceRows: [{ amount: 100, currency: "USD" }, { amount: 150, currency: "EUR" }, { amount: 25, currency: "USD" }],
  })
  assert.deepEqual(mixed, [["EUR", 150], ["USD", 125]])
  assert.deepEqual(invoiceCurrencyTotals({ amount: 42.25, currency: "EGP" }), [["EGP", 42.25]])
  assert.ok(compareInvoiceTotals([["USD", 10]], [["USD", 100]]) < 0)
  assert.ok(compareInvoiceTotals([["EUR", 1000]], [["USD", 10]]) < 0)
})

const travel = {
  id: "travel-1", module: "travel", status: "in_progress", requesterEmail: "employee@example.com",
  payload: { needsHrLetter: true, linkedHrLetterRequestId: "letter-1", passport: { id: "passport-1" }, invitationLetter: { id: "invitation-1" } },
}
const letter = {
  id: "letter-1", module: "hr_travel_letter", requesterEmail: "employee@example.com",
  payload: { linkedTravelRequestId: "travel-1", passportAttachment: { id: "passport-1" }, invitationLetterAttachment: { id: "invitation-1" } },
}

test("travel letters become eligible only when the source request is being processed", () => {
  assert.equal(canCreateHrTravelLetter(travel), true)
  for (const status of ["draft", "new", "awaiting_approval", "cancelled"]) {
    assert.equal(canCreateHrTravelLetter({ ...travel, status }), false)
  }
})

test("an HR letter shares only its verified source documents", () => {
  assert.equal(linkedTravelLetterDocument(travel, letter, "passport")?.id, "passport-1")
  assert.equal(linkedTravelLetterDocument(travel, letter, "invitation")?.id, "invitation-1")
  assert.equal(linkedTravelLetterDocument(travel, { ...letter, id: "unlinked" }, "passport"), null)
  assert.equal(linkedTravelLetterDocument(travel, { ...letter, payload: { ...letter.payload, passportAttachment: { id: "invitation-1" } } }, "passport"), null)
})
