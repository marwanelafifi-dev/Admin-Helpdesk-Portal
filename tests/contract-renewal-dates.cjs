const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { test } = require("node:test")

const load = require("jiti")(__filename, { alias: { "@": path.resolve(__dirname, "../src") }, cache: false })
const { cycleDates, dueStage, hrReminderDate } = load("@/lib/contractRenewals")

test("contract end includes the final calendar day of the configured term", t => {
  const previous = process.env.CONTRACT_LENGTH_MONTHS
  t.after(() => {
    if (previous === undefined) delete process.env.CONTRACT_LENGTH_MONTHS
    else process.env.CONTRACT_LENGTH_MONTHS = previous
  })
  process.env.CONTRACT_LENGTH_MONTHS = "12"
  const dates = cycleDates("2026-01-01")
  assert.equal(dates.contractEnd, "2026-12-31")
  assert.equal(hrReminderDate(dates.contractEnd), "2026-12-24")
  const cycle = { ...dates, notice3: "2026-10-11", status: "scheduled" }
  assert.equal(dueStage(cycle, "2026-12-31"), "notice_3")
  assert.equal(dueStage(cycle, "2027-01-01"), null)
  assert.equal(cycleDates("2024-01-01").contractEnd, "2024-12-31")
  process.env.CONTRACT_LENGTH_MONTHS = "6"
  assert.equal(cycleDates("2026-04-15").contractEnd, "2026-10-14")
})

test("existing contract ends convert once and preserve decisions and notification history", t => {
  const original = process.cwd()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "renewal-dates-"))
  process.chdir(dir)
  t.after(() => {
    process.chdir(original)
    fs.rmSync(dir, { recursive: true, force: true })
  })
  fs.mkdirSync("data")
  const filename = path.join("data", "contract-renewals.json")
  const legacy = {
    cycles: [
      { id: "annual", contractEnd: "2027-01-01", notice1: "2026-10-01", status: "scheduled" },
      { id: "short", contractEnd: "2026-10-15", status: "closed_renewed", decision: "renew" },
    ],
    notifications: [{ id: "sent", cycleId: "annual", status: "sent" }],
  }
  fs.writeFileSync(filename, JSON.stringify(legacy))
  const { readRenewalStore, claimRenewalSlot } = load("@/lib/contractRenewalStore")
  const converted = readRenewalStore()
  assert.deepEqual(converted.cycles, [
    { ...legacy.cycles[0], contractEnd: "2026-12-31" },
    { ...legacy.cycles[1], contractEnd: "2026-10-14" },
  ])
  assert.deepEqual(converted.notifications, legacy.notifications)
  assert.deepEqual(readRenewalStore().cycles, converted.cycles)
  claimRenewalSlot("2026-12-09T09:00")
  assert.deepEqual(JSON.parse(fs.readFileSync(filename)).cycles, converted.cycles)
  assert.deepEqual(readRenewalStore().cycles, converted.cycles)
})
