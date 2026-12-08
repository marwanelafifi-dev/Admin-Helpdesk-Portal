const assert = require("node:assert/strict")
const { after, test } = require("node:test")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const nodemailer = require("nodemailer")

// Run under node --test. All stores and SMTP deliveries belong to this fixture.
const src = path.resolve(__dirname, "../src")
const load = require("jiti")(__filename, { alias: { "@": src }, cache: false })
const originalDir = process.cwd()
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-mail-"))
process.chdir(dir)
fs.mkdirSync("data")
const write = (name, value) => fs.writeFileSync(path.join("data", name + ".json"), JSON.stringify(value))
const messages = []
const transport = nodemailer.createTransport
nodemailer.createTransport = options => ({ sendMail: async message => { messages.push({ ...message, smtpUser: options.auth.user }) } })
after(() => {
  nodemailer.createTransport = transport
  process.chdir(originalDir)
  fs.rmSync(dir, { recursive: true, force: true })
})

const ap = "ap@si-ware.com", hr = "human.resources@si-ware.com", help = "adminhelpdesk@si-ware.com"
const staff = { admin: "admin@example.test", hr: "people@example.test", finance: "finance@example.test" }
const owner = "requester@example.test", manager = "manager@example.test", copy = "copy@example.test"
const financeSender = "finance.sender@example.test"
const roles = { admin: "Administration Team", hr: "People Team - Si-Ware Systems", finance: "Finance Team" }
write("users", Object.entries(staff).map(([id, email]) => ({ id, email, name: id, role: roles[id], active: true })))
write("email-config", { accounts: Object.fromEntries(Object.entries({ admin: help, hr, finance: financeSender })
  .map(([fn, smtp_user]) => [fn, { method: "gmail_app_password", values: { smtp_user, smtp_password: "fixture" } }])) })
write("platform-settings", { feedbackSurveyEnabled: true })
const { requestEmailRecipients } = load("@/lib/requestEmailRecipients")
const { renewalEmailRecipients } = load("@/lib/contractRenewalService")
const { deliverFeedbackSurveyForRequest } = load("@/lib/feedbackSurveyDelivery")
const { feedbackStore } = load("@/lib/feedbackStore")
const mail = load("@/lib/emailService")
const request = (module, letter = false) => ({
  id: "REQ-" + module, module, title: "Fixture", requesterEmail: owner, requesterName: "Employee",
  assignedToEmail: manager, adminCc: [], status: "new",
  payload: { directManagerEmail: manager, ccEmails: [copy], needsHrLetter: letter },
})
function audience(result, to, cc = []) {
  assert.deepEqual([...result.to].sort(), [...to].sort())
  assert.deepEqual([...(result.cc ?? [])].sort(), [...cc].sort())
}

test("each portal addresses only the recipients for the event", () => {
  const modules = {
    admin: ["general", "shipping", "purchase", "event", "maintenance", "hr", "travel"],
    hr: ["hr_general", "hr_letter", "hr_travel_letter"],
    finance: ["finance_invoice_payment", "finance_reimbursement", "finance_travel_reimbursement"],
  }
  for (const [fn, services] of Object.entries(modules)) {
    const box = { admin: help, finance: ap, hr }[fn]
    for (const module of services) {
      const record = request(module)
      const main = [box, staff[fn]]
      if (fn !== "finance") main.push(owner)
      audience(requestEmailRecipients(record, "submission"), main, [copy, manager])
      for (const event of ["decision", "status"]) audience(requestEmailRecipients(record, event), [box, owner, copy, manager])
      audience(requestEmailRecipients(record, "comment"), [owner, copy, manager])
      audience(requestEmailRecipients(record, "assignment"), [manager])
      audience(requestEmailRecipients(record, "approval"), [manager], [box, owner, copy])
    }
  }
  const named = request("hr_general")
  named.payload.ccEmails = [financeSender, "finance.sender+tag@example.test", staff.finance, ap, help, owner]
  audience(requestEmailRecipients(named, "submission"), [hr, staff.hr, owner], [staff.finance, manager])
})

test("Travel keeps AP on approval and copies HR when a letter is requested", () => {
  const record = request("travel", true)
  audience(requestEmailRecipients(record, "approval"), [manager], [help, owner, copy, hr, staff.hr])
  record.status = "in_progress"
  record.adminCc = [ap]
  for (const event of ["status", "decision"]) {
    audience(requestEmailRecipients(record, event), [help, ap, owner, copy, manager], [hr, staff.hr])
  }
  audience(requestEmailRecipients(record, "comment"), [owner, copy, manager], [hr, staff.hr])
  record.payload.needsHrLetter = false
  audience(requestEmailRecipients(record, "decision"), [help, ap, owner, copy, manager])
})

test("only the selected manager receives actionable Travel approval links", async () => {
  const { to, cc } = requestEmailRecipients(request("travel", true), "approval")
  const approveUrl = "https://example.test/manager-action/approve"
  const rejectUrl = "https://example.test/manager-action/reject"
  await mail.sendTravelApprovalEmail({ to: to[0], cc, requestId: "TRAVEL", requestTitle: "Fixture", approveUrl, rejectUrl })
  const [action, readOnly] = messages.slice(-2)
  audience(action, [manager])
  audience(readOnly, [help, owner, copy, hr, staff.hr])
  for (const url of [approveUrl, rejectUrl]) {
    assert.ok(action.html.includes(url))
    assert.ok(!readOnly.html.includes(url))
  }
})

test("renewal manager, HR follow-up, escalation and personal test audiences stay distinct", async () => {
  const configured = [hr, ap, financeSender, help, staff.admin, staff.finance]
  audience(renewalEmailRecipients(configured, staff.finance), [staff.finance], [hr, staff.hr])
  audience(renewalEmailRecipients(configured), [hr], [staff.hr])
  assert.deepEqual(renewalEmailRecipients(configured, ap).to, [])
  await mail.sendRenewalOutcomeEmail({ to: configured, cc: configured, employeeName: "Fixture", manager, approved: false, preview: true })
  audience(messages.at(-1), ["marwan.elafifi@si-ware.com"])
})

test("survey retry uses the current requester and invalidates a mismatched pending link", async () => {
  const record = { ...request("hr_letter"), status: "completed" }
  const old = feedbackStore.createSurvey({ requestId: record.id, requestTitle: "Old", requesterName: "Old", requesterEmail: staff.finance, module: "general" })
  const before = messages.length
  await Promise.all([deliverFeedbackSurveyForRequest(record), deliverFeedbackSurveyForRequest(record)])
  assert.equal(messages.length, before + 1)
  audience(messages.at(-1), [owner])
  assert.equal(feedbackStore.findSurvey(old.id), null)
  assert.equal((await deliverFeedbackSurveyForRequest(record)).reason, "already_sent")
  assert.equal((await deliverFeedbackSurveyForRequest({ ...record, requesterEmail: financeSender })).reason, "invalid_recipient")
  assert.equal((await deliverFeedbackSurveyForRequest({ ...record, module: "unknown" })).reason, "unknown_module")
})

test("SLA, personal feedback, welcome and targeted announcements retain their delivery rules", async () => {
  const info = { requestId: "REQ", requestTitle: "Fixture", requesterName: "Employee", status: "new", slaBasis: "submission", deadline: "2027-01-01" }
  await mail.sendFinanceSlaReminderEmail({ ...info, module: "finance_reimbursement", reminderWorkingDay: 3, slaWorkingDays: 7 })
  audience(messages.at(-1), [ap])
  await mail.sendAdminSlaReminderEmail({ ...info, module: "general", reminderDay: 7 })
  audience(messages.at(-1), [help])
  await mail.sendFeedbackStatusChangeEmail({ id: "FB", userEmail: owner, userName: "Employee", title: "Fixture", comment: "Fixture" }, "completed", "Admin")
  audience(messages.at(-1), [owner])
  await mail.sendWelcomeEmail({ to: owner, name: "Employee", password: "fixture", loginUrl: "https://example.test/login" })
  audience(messages.at(-1), [owner])
  await mail.sendAnnouncementEmail({ to: [owner], cc: [copy], subject: "Fixture", body: "Fixture" })
  audience(messages.at(-1), [owner], [copy])
  const count = messages.length
  await assert.rejects(mail.sendWelcomeEmail({ to: owner + "," + financeSender, name: "Employee", loginUrl: "https://example.test/login" }), /valid mailbox/)
  assert.equal(messages.length, count)
})

test("request email actions use the same request scope as attachments", () => {
  const { requestStore } = load("@/lib/requestStore")
  const { canAccessRequest } = load("@/lib/requestAccess")
  const saved = requestStore.create({ ...request("hr_general"), createdAt: new Date().toISOString(), requesterId: "requester" })
  const finance = { role: roles.finance, permissions: ["read", "read_own"], email: staff.finance }
  assert.equal(canAccessRequest(finance, saved.id), false)
  assert.equal(canAccessRequest({ ...finance, email: copy }, saved.id), true)
  assert.equal(canAccessRequest({ ...finance, email: owner }, saved.id), true)
  assert.equal(canAccessRequest({ ...finance, role: roles.hr, email: staff.hr }, saved.id), true)
})

test("an open Finance SLA reminder waits for a dedicated sender and retries on a later working day", async () => {
  const { runFinanceSlaReminderCheck } = load("@/lib/financeSlaReminderScheduler")
  const { readFinanceSlaReminders } = load("@/lib/financeSlaReminderStore")
  const { requestStore } = load("@/lib/requestStore")
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  const { finance, ...otherAccounts } = config.accounts
  const before = messages.length
  const run = async date => {
    runFinanceSlaReminderCheck(new Date(date + "T10:00:00Z"))
    await new Promise(resolve => setImmediate(resolve))
  }
  write("platform-settings", { feedbackSurveyEnabled: true, financeSlaWorkingDays: 4, financeSlaReminderDay: 1 })
  requestStore.create({ ...request("finance_reimbursement"), createdAt: "2026-12-09T10:00:00Z", requesterId: "requester" })
  try {
    write("email-config", { accounts: otherAccounts })
    await run("2026-12-10")
    assert.equal(messages.length, before)
    assert.equal(readFinanceSlaReminders().length, 1)
    assert.equal(readFinanceSlaReminders()[0].emailSentAt, undefined)
    write("email-config", { accounts: { ...otherAccounts, finance: { ...finance, values: { ...finance.values, smtp_user: help } } } })
    await run("2026-12-10")
    assert.equal(messages.length, before)
    write("email-config", config)
    await run("2026-12-11")
    await run("2026-12-12")
    assert.equal(messages.length, before)
    await run("2026-12-13")
    await run("2026-12-14")
    assert.equal(messages.length, before + 1)
    audience(messages.at(-1), [ap])
    assert.equal(messages.at(-1).smtpUser, financeSender)
    assert.ok(readFinanceSlaReminders()[0].emailSentAt)
  } finally {
    write("email-config", config)
  }
})
