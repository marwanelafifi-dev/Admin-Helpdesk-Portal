import { test } from "node:test"
import assert from "node:assert/strict"
import { isInterruptedRenewalDelivery, isRenewalDecisionClosed, renewalDecisionDeadline, renewalHrEscalation } from "../src/lib/contractRenewals.ts"

test("a delayed final renewal notice gives the manager three days from delivery", () => {
  assert.equal(renewalDecisionDeadline("2026-12-17"), "2026-12-20")
  assert.equal(renewalDecisionDeadline("2026-12-17", "2026-12-10"), "2026-12-20")
  assert.equal(renewalDecisionDeadline("2026-12-17", "2026-12-21"), "2026-12-24")
})

test("interrupted notices can be recovered while recent and sent deliveries are preserved", () => {
  const attempt = { channel: "email", cycleId: "cycle-1", status: "pending", lastAttemptAt: "2026-12-21T07:00:00Z" }
  const later = Date.parse("2026-12-21T07:30:00Z")
  assert.equal(isInterruptedRenewalDelivery(attempt, later - 1), false)
  assert.equal(isInterruptedRenewalDelivery(attempt, later), true)
  assert.equal(isInterruptedRenewalDelivery({ ...attempt, lastAttemptAt: undefined }, later), true)
  assert.equal(isInterruptedRenewalDelivery({ ...attempt, status: "sent" }, later), false)
  assert.equal(isInterruptedRenewalDelivery({ ...attempt, cycleId: "preview-1" }, later), false)
})

test("manager decisions stay open through the Cairo deadline and reject late submissions", () => {
  const cycle = { id: "c1", notice3: "2026-12-17" }
  const final = { cycleId: cycle.id, channel: "email", stage: "notice_3", status: "sent", sentAt: "2026-12-21T08:00:00Z" }
  assert.equal(isRenewalDecisionClosed(cycle, [final], "2026-12-24"), false)
  assert.equal(isRenewalDecisionClosed(cycle, [final], "2026-12-25"), true)
  assert.equal(isRenewalDecisionClosed(cycle, [{ ...final, decisionDeadline: "2026-12-26" }], "2026-12-25"), false)
  assert.equal(isRenewalDecisionClosed(cycle, [{ ...final, status: "failed" }], "2026-12-25"), false)
})

test("HR escalation uses the next Cairo working day after contract end when the final notice never sends", () => {
  const cycle = { id: "c1", notice3: "2026-12-14", contractEnd: "2026-12-17" }
  const final = { cycleId: cycle.id, channel: "email", stage: "notice_3" }
  const expected = { due: "2026-12-20", finalNoticeSent: false }
  assert.deepEqual(renewalHrEscalation(cycle, []), expected)
  assert.deepEqual(renewalHrEscalation(cycle, [{ ...final, status: "failed" }]), expected)
  assert.deepEqual(renewalHrEscalation(cycle, [{ ...final, status: "dry_run" }]), expected)
  const lateDelivery = { ...final, status: "sent", sentAt: "2026-12-17T08:00:00Z" }
  assert.deepEqual(renewalHrEscalation(cycle, [lateDelivery]), { due: "2026-12-21", finalNoticeSent: true })
})
