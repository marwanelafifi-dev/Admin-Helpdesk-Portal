const fs = require("node:fs")
const path = require("node:path")
const { randomUUID } = require("node:crypto")
const { parseArgs } = require("node:util")

// Run against the mounted data directory with the application stopped when applying.
// Keep the employee selection in the operator's command, outside version control.
function reconcile(store, options, now = new Date().toISOString()) {
  const actor = options.actor?.trim().toLowerCase()
  if (!actor || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actor)) throw Error("Supply the HR operator's email with --actor.")
  const audit = []
  const report = []
  const approvals = new Set()
  const retirements = new Set()
  function current(id, selected) {
    if (selected.has(id)) throw Error("Duplicate employee ID " + id)
    selected.add(id)
    const employees = store.employees.filter(e => String(e.employeeId) === id)
    const employee = employees[0]
    if (employees.length !== 1 || !employee.isActive || !employee.renewalRequired) throw Error("Expected one active renewal-required employee for " + id)
    const base = employee.lastRenewalDate || employee.startDate
    const cycles = store.cycles.filter(c => c.employeeEmail === employee.email && c.baseDate === base)
    if (!base || cycles.length !== 1) throw Error("Expected one current cycle for " + id)
    return { employee, cycle: cycles[0] }
  }
  function log(action, employee, cycle, oldValue, newValue) {
    audit.push({ id: randomUUID(), actor, at: now, action, targetEmail: employee.email, cycleId: cycle.id, oldValue, newValue })
  }
  for (const spec of options["retire-test"] || []) {
    const match = /^(\d+)=(renew|not_renew)@(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z)$/.exec(spec)
    if (!match) throw Error("Use --retire-test ID=DECISION@UTC_TIMESTAMP.")
    const [, id, decision, timestamp] = match
    const { employee, cycle } = current(id, retirements)
    const tests = store.tests.filter(t => t.cycleId === cycle.id)
    const test = tests[0]
    if (!test && store.audit.some(a => a.action === "personal_test_retired" && a.cycleId === cycle.id && a.newValue === spec && a.actor === actor)) {
      report.push(id + " " + employee.fullName + " | Personal test already archived")
      continue
    }
    if (cycle.decision || !["scheduled", "notice_1_sent", "notice_2_sent", "notice_3_sent", "overdue"].includes(cycle.status)) throw Error("Expected an open live cycle for " + id)
    if (tests.length !== 1 || test.decision !== decision || test.decisionBy?.toLowerCase() !== actor ||
        Math.floor(Date.parse(test.decisionAt) / 1000) !== Date.parse(timestamp) / 1000) throw Error("The personal test no longer matches for " + id)
    log("personal_test_retired", employee, cycle, JSON.stringify(test), spec)
    store.tests = store.tests.filter(t => t.id !== test.id)
    report.push(id + " " + employee.fullName + " | Archive personal test")
  }
  for (const group of options.approve || []) {
    const match = /^(\d{4}-\d{2}-\d{2})=(\d+(?:,\d+)*)$/.exec(group)
    if (!match) throw Error("Use --approve YYYY-MM-DD=ID,ID with the expected cycle start.")
    for (const id of match[2].split(",")) {
      const { employee, cycle } = current(id, approvals)
      if (cycle.baseDate !== match[1]) throw Error("Cycle start has changed for " + id)
      if (cycle.decision === "renew" && cycle.decisionSource === "hr_import" && cycle.decisionBy === actor) {
        report.push(id + " " + employee.fullName + " | HR approval already recorded")
        continue
      }
      if (cycle.decision || cycle.closedAt || cycle.pendingRenewalDate || cycle.newRenewalDate ||
          !["scheduled", "notice_1_sent", "notice_2_sent", "notice_3_sent", "overdue"].includes(cycle.status) ||
          store.tests.some(t => t.cycleId === cycle.id && t.decision)) throw Error("Expected an undecided cycle for " + id)
      log("hr_approval_imported", employee, cycle, cycle.status, "decided_renew")
      Object.assign(cycle, { decision: "renew", status: "decided_renew", decisionSource: "hr_import",
        decisionBy: actor, decisionAt: now, updatedAt: now })
      report.push(id + " " + employee.fullName + " | Approved · awaiting signed contract")
    }
  }
  if (!approvals.size && !retirements.size) throw Error("Select at least one employee.")
  store.audit.unshift(...audit)
  return { changes: audit.length, report }
}

function run(args) {
  const { values } = parseArgs({ args, options: {
    actor: { type: "string" }, approve: { type: "string", multiple: true },
    "retire-test": { type: "string", multiple: true }, apply: { type: "boolean" },
  } })
  const file = path.resolve("data/contract-renewals.json")
  const original = fs.readFileSync(file)
  const store = JSON.parse(original)
  const { changes, report } = reconcile(store, values)
  console.log(report.join("\n"))
  if (!changes || !values.apply) {
    console.log(changes ? "Preview only. Changes planned: " + changes : "Already applied.")
    return
  }
  const suffix = randomUUID()
  const backup = file + "." + suffix + ".bak"
  const tmp = file + "." + suffix + ".tmp"
  fs.writeFileSync(backup, original, { flag: "wx", mode: 0o600 })
  try {
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { flag: "wx", mode: 0o600 })
    fs.renameSync(tmp, file)
  } finally { fs.rmSync(tmp, { force: true }) }
  console.log("Applied " + changes + " changes. Backup: " + backup)
}

if (require.main === module) {
  try { run(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 1 }
}
module.exports = { reconcile, run }
