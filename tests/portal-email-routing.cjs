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
      const main = [box, staff[fn], owner]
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
  const employee = { email: owner }
  audience(renewalEmailRecipients(employee, configured, staff.finance), [staff.finance], [hr, staff.hr])
  audience(renewalEmailRecipients(employee, configured), [hr], [staff.hr])
  assert.deepEqual(renewalEmailRecipients(employee, configured, ap).to, [])
  const employeeInHr = { email: staff.hr, aliases: ["old-address@example.test"] }
  const hrWithEmployee = [hr, staff.hr, "OLD-ADDRESS+renewal@example.test"]
  audience(renewalEmailRecipients(employeeInHr, hrWithEmployee, manager), [manager], [hr])
  audience(renewalEmailRecipients(employeeInHr, hrWithEmployee), [hr])
  audience(renewalEmailRecipients(employeeInHr, hrWithEmployee, "PEOPLE+manager@example.test"), [], [hr])
  audience(renewalEmailRecipients(employee, [owner]), [staff.hr])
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

test("all renewal sends and bells exclude the employee even with overlapping HR, Full Access and test identities", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-08T08:00:00Z") })
  const { startRenewalTest, readRenewalStore, saveCycle, saveNotification } = load("@/lib/contractRenewalStore")
  const { runContractRenewalNotifications, runRenewalHrFollowups, notifyRenewalOutcome, retryRenewalDelivery } = load("@/lib/contractRenewalService")
  const { serverNotificationStore } = load("@/lib/serverNotificationStore")
  const { renewalTestRecipient } = load("@/lib/contractRenewalTest")
  const users = JSON.parse(fs.readFileSync("data/users.json", "utf8"))
  const env = { NOTIFICATIONS_DRY_RUN: "false", NOTIFICATIONS_REDIRECT_TO: "", HR_NOTIFY_EMAILS: [hr, staff.hr, owner].join(","), AUTH_SECRET: "synthetic-portal-test-key-for-mocked-email" }
  for (const [key, value] of Object.entries(env)) {
    const original = process.env[key]
    t.after(() => { if (original === undefined) delete process.env[key]; else process.env[key] = original })
    process.env[key] = value
  }
  t.after(() => write("users", users))
  write("users", [...users, { id: "employee-full-access", email: owner, role: "Full Access", active: true }])
  const employee = { email: owner, aliases: [staff.hr, renewalTestRecipient], fullName: "Employee", managerEmail: manager, startDate: "2025-12-15", isActive: true, renewalRequired: true }
  const cycle = { id: "renewal-fixture", employeeEmail: owner, baseDate: employee.startDate, contractEnd: "2026-12-15", notice1: "2026-09-15", notice2: "2026-09-22", notice3: "2026-09-25", status: "scheduled" }
  const preview = { id: "preview-employee-existing", cycleId: cycle.id, employeeName: employee.fullName }
  write("contract-renewals", { employees: [employee], cycles: [cycle], tests: [preview] })
  const before = messages.length
  assert.equal(startRenewalTest(cycle.id), null)
  assert.equal(await notifyRenewalOutcome(preview.id, employee.fullName, renewalTestRecipient, true), "failed")
  assert.equal(messages.length, before)

  // Retry an existing failure whose stored audience includes the employee.
  saveNotification({ id: "old-delivery", cycleId: cycle.id, channel: "email", stage: "notice_3", status: "failed", to: owner, cc: [staff.hr] })
  assert.equal((await retryRenewalDelivery("old-delivery")).status, "sent")
  audience(messages.at(-1), [manager], [hr])
  assert.equal(await runContractRenewalNotifications(), 0)
  const third = readRenewalStore().notifications.find(n => n.id === "old-delivery")
  saveNotification({ ...third, sentAt: "2026-12-07T08:00:00Z" })
  await runRenewalHrFollowups()
  for (const decision of ["renew", "not_renew"]) {
    const decided = { ...cycle, id: decision, decision }
    saveCycle(decided)
    await runRenewalHrFollowups(undefined, decided.id)
  }
  const followups = messages.slice(before + 1)
  assert.equal(followups.length, 5) // escalation and both outcomes with their HR deadline reminders
  for (const message of followups) audience(message, [hr])
  for (const id of ["hr", "employee-full-access"]) assert.deepEqual(serverNotificationStore.getForUser(id), [])
})

test("SLA, personal feedback, welcome and targeted announcements retain their delivery rules", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-08T08:00:00Z") })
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
  const saved = requestStore.create({ ...request("hr_general"), status: "completed", createdAt: new Date().toISOString(), requesterId: "requester" })
  const finance = { role: roles.finance, permissions: ["read", "read_own"], email: staff.finance }
  assert.equal(canAccessRequest(finance, saved.id), false)
  assert.equal(canAccessRequest({ ...finance, email: copy }, saved.id), true)
  assert.equal(canAccessRequest({ ...finance, email: owner }, saved.id), true)
  assert.equal(canAccessRequest({ ...finance, role: roles.hr, email: staff.hr }, saved.id), true)
})

test("an open Finance SLA reminder waits for a dedicated sender and retries on a later working day", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-09T10:00:00Z") })
  const { runFinanceSlaReminderCheck } = load("@/lib/financeSlaReminderScheduler")
  const { readFinanceSlaReminders } = load("@/lib/financeSlaReminderStore")
  const { requestStore } = load("@/lib/requestStore")
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  const { finance, ...otherAccounts } = config.accounts
  const before = messages.length
  const run = async date => {
    t.mock.timers.setTime(Date.parse(date + "T10:00:00Z"))
    runFinanceSlaReminderCheck()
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

test("People Team settings and open-request reminders use an independent policy, history and sender", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-15T10:00:00Z") })
  const { runRequestSlaReminderCheck } = load("@/lib/financeSlaReminderScheduler")
  const { slaReminderStores } = load("@/lib/financeSlaReminderStore")
  const { requestStore } = load("@/lib/requestStore")
  const { serverNotificationStore } = load("@/lib/serverNotificationStore")
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  const settings = JSON.parse(fs.readFileSync("data/platform-settings.json", "utf8"))
  t.after(() => { write("email-config", config); write("platform-settings", settings) })
  write("roles", [{ id: "people", name: roles.hr, permissions: ["read"] }])
  const authPath = path.join(dir, "sla-settings-session.cjs")
  fs.writeFileSync(authPath, "exports.getToken = async () => exports.token")
  const auth = require(authPath)
  const api = require("jiti")(__filename, { alias: { "@auth/core/jwt": authPath, "@": src }, cache: false })("@/app/api/admin/settings/route")
  const save = body => api.POST({ nextUrl: new URL("https://example.test"), json: async () => body })
  const saved = async () => (await (await api.GET()).json()).settings
  assert.equal((await saved()).peopleSlaWorkingDays, "4")
  assert.equal((await saved()).peopleSlaReminderDay, "3")
  auth.token = { role: roles.hr }
  assert.equal((await save({ peopleSlaReminderDay: 1 })).status, 403)
  auth.token = { permissions: ["settings"] }
  for (const invalid of [{ peopleSlaReminderDay: 4 }, { peopleSlaWorkingDays: 61 }, { peopleSlaReminderDay: "1.5" }]) {
    assert.equal((await save(invalid)).status, 400)
  }
  assert.equal((await save({ peopleSlaWorkingDays: 5, peopleSlaReminderDay: 2 })).status, 200)
  assert.equal((await saved()).financeSlaWorkingDays, settings.financeSlaWorkingDays)
  const create = (module, status = "new") => requestStore.create({
    ...request(module), status, requesterId: "requester", createdAt: "2026-12-15T10:00:00Z",
  })
  const open = ["hr_general", "hr_letter", "hr_travel_letter"].map(module => create(module))
  const closing = create("hr_letter")
  for (const status of ["draft", "completed", "cancelled", "delivered", "rejected"]) create("hr_general", status)
  for (const module of ["hr", "travel", "finance_invoice_payment"]) create(module)
  const run = async day => {
    t.mock.timers.setTime(Date.parse(day + "T10:00:00Z"))
    const result = runRequestSlaReminderCheck("hr")
    await new Promise(resolve => setImmediate(resolve))
    return result
  }
  const before = messages.length
  const financeHistory = slaReminderStores.finance.read()
  const { hr: hrAccount, ...others } = config.accounts
  write("email-config", { accounts: others })
  assert.equal(await run("2026-12-16"), 0)
  assert.equal(await run("2026-12-17"), 4)
  assert.ok(slaReminderStores.hr.read().every(record => !record.emailSentAt && record.deadlineDate === "2026-12-22"))
  requestStore.transitionIfStatus(closing.id, ["new"], record => ({ ...record, status: "completed" }))
  write("email-config", { accounts: { ...others, hr: { ...hrAccount, values: { ...hrAccount.values, smtp_user: help } } } })
  await run("2026-12-17")
  write("email-config", config)
  await run("2026-12-18")
  await run("2026-12-19")
  assert.equal(messages.length, before)
  assert.equal((await save({ peopleSlaReminderDay: 4 })).status, 200)
  await run("2026-12-20")
  await run("2026-12-21")
  const delivered = messages.slice(before)
  assert.deepEqual(delivered.map(m => m.headers["X-ARP-Request-ID"]).sort(), open.map(r => r.id).sort())
  for (const message of delivered) {
    audience(message, [hr])
    assert.equal(message.smtpUser, hr)
    assert.match(message.html, /departments\/hr\/requests\//)
    assert.match(message.html, /Working day 2 after submission of 5/)
  }
  const hrIds = new Set(slaReminderStores.hr.read().map(r => r.requestId))
  assert.deepEqual(hrIds, new Set([...open, closing].map(r => r.id)))
  assert.equal(slaReminderStores.hr.read().filter(r => r.emailSentAt).length, 3)
  assert.deepEqual(slaReminderStores.finance.read(), financeHistory)
  for (const user of ["finance", "admin"]) assert.ok(serverNotificationStore.getForUser(user).every(n => !hrIds.has(n.requestId)))
  assert.ok(serverNotificationStore.getForUser("hr").some(n => n.requestId === closing.id))
})

test("Finance approval emails and signed decisions follow each form's approval rules", async () => {
  const authPath = path.join(dir, "approval-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => exports.session")
  const fixture = require(authPath)
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const route = name => routes("@/app/api/requests/[id]/" + name + "/route")
  const dispatch = route("send-approval-email").POST
  const approve = route("approve").GET
  const reject = route("reject")
  const { requestStore } = routes("@/lib/requestStore")
  const previousSecret = process.env.AUTH_SECRET
  process.env.AUTH_SECRET = "approval-test-fixture-secret-at-least-32-characters"
  const save = (module, payload, status = "awaiting_approval") => requestStore.create({
    ...request(module), payload: { ccEmails: [copy, help, hr], ...payload },
    requesterId: "requester", createdAt: new Date().toISOString(), status, statusHistory: [],
  })
  const context = id => ({ params: Promise.resolve({ id }) })
  const send = id => dispatch(new Request("https://example.test/api/requests/" + id + "/send-approval-email", { method: "POST" }), context(id))
  const signIn = email => { fixture.session = { user: { id: email, email, role: email === staff.finance ? roles.finance : "Employee", permissions: ["read"] } } }
  const invoiceRows = [{ supplier: "Fixture A", amount: 10, currency: "USD" }, { supplier: "Fixture B", amount: 20, currency: "EUR" }]
  const cases = [
    ["finance_reimbursement", { poOption: "no_po", directManagerEmail: manager }, manager, "approve"],
    ["finance_travel_reimbursement", { authorizedManager: manager }, manager, "reject"],
    ["finance_invoice_payment", { poOrContract: "contract", directManagerEmail: manager, invoiceRows }, manager, "approve"],
    ["finance_invoice_payment", { poOrContract: "other", directManagerEmail: manager }, manager, "reject"],
    ["finance_invoice_payment", { poOrContract: "po", approverEmail: copy, directManagerEmail: manager }, copy, "approve"],
  ]
  try {
    for (const [module, payload, recipient, decision] of cases) {
      const record = save(module, payload)
      signIn(staff.finance)
      const before = messages.length
      assert.equal((await send(record.id)).status, 200)
      const [action, information] = messages.slice(before)
      assert.equal(messages.length, before + 2)
      audience(action, [recipient])
      audience(information, [ap, owner, ...(recipient === copy ? [] : [copy])])
      assert.equal(action.smtpUser, financeSender)
      assert.equal(information.smtpUser, financeSender)
      if (payload.invoiceRows) {
        assert.match(action.html, /10\.00 USD/)
        assert.match(action.html, /20\.00 EUR/)
      }
      assert.ok(!information.html.includes("?token="))
      const url = new URL(action.html.match(new RegExp('href="([^"]*/' + decision + '\\?token=[^"]+)"'))[1])
      url.searchParams.set("fresh", "1")
      const ctx = context(record.id)
      const open = decision === "approve" ? approve : reject.GET
      signIn(owner)
      assert.equal((await open(new Request(url), ctx)).status, 403)
      signIn(recipient)
      assert.equal((await open(new Request(url), ctx)).status, 200)
      if (decision === "reject") {
        const post = reason => reject.POST(new Request(url, {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: url.searchParams.get("token"), reason }),
        }), ctx)
        assert.equal((await post("")).status, 400)
        assert.equal((await post("Needs correction")).status, 200)
        assert.ok(messages.at(-1).html.includes("Needs correction"))
      }
      const saved = requestStore.get(record.id)
      assert.equal(saved.status, decision === "approve" ? "in_progress" : "cancelled")
      assert.equal(saved.statusHistory.at(-1).changedBy, recipient)
      assert.equal(messages.length, before + 3)
      audience(messages.at(-1), [...new Set([ap, owner, copy, recipient])])
      assert.equal(messages.at(-1).smtpUser, financeSender)
      signIn(staff.finance)
      assert.equal((await send(record.id)).status, 409)
    }
    const before = messages.length
    assert.equal((await send(save("finance_reimbursement", { poOption: "has_po" }).id)).status, 400)
    assert.equal((await send(save("finance_invoice_payment", { poOrContract: "po" }).id)).status, 400)
    assert.equal((await send(save("finance_travel_reimbursement", { authorizedManager: manager }, "new").id)).status, 409)
    assert.equal(messages.length, before)
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET
    else process.env.AUTH_SECRET = previousSecret
  }
})

test("saved request events dispatch once with a server actor and only their own attachments", async () => {
  const authPath = path.join(dir, "request-events-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => exports.session")
  const auth = require(authPath)
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const save = body => routes("@/app/api/requests/route").POST(new Request("https://example.test/api/requests", {
    method: "POST", body: JSON.stringify(body),
  }))
  const signIn = (id, email, role, permissions) => {
    auth.session = { user: { id, email, role, permissions, name: "Saved actor " + id } }
  }
  signIn("requester", owner, "Requester", ["read_own"])
  const initial = { ...request("hr_general"), assignedToEmail: null, id: "PENDING-events", clientRequestId: "event-submission",
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), statusHistory: [], commentHistory: [] }
  const start = messages.length
  const response = await save({ operation: "create", request: initial })
  assert.equal(response.status, 200)
  const { request: created } = await response.json()
  assert.equal(messages.length, start + 1)
  assert.match(messages.at(-1).html, /Saved actor requester/)
  await save({ operation: "create", request: initial })
  assert.equal(messages.length, start + 1)
  const changed = { ...created, status: "in_progress", assignedToId: "hr", updatedAt: "2032-01-01T10:00:00Z", statusHistory: [] }
  assert.equal((await save({ request: changed })).status, 403)
  assert.equal((await save({ request: { ...changed, status: "invalid-fixture-state" } })).status, 400)
  assert.equal(routes("@/app/api/notifications/email/route").POST().status, 410)
  assert.equal(messages.length, start + 1)
  signIn("operator", "operator@example.test", "Full Access", ["*"])
  const updated = await save({ request: changed })
  assert.equal(updated.status, 200)
  assert.equal(messages.length, start + 3)
  for (const m of messages.slice(-2)) assert.match(m.html, /Saved actor operator/)
  assert.equal((await save({ request: changed })).status, 200)
  assert.equal(messages.length, start + 3)
  const previous = { id: "older", authorId: "operator", content: "Other comment", createdAt: created.createdAt,
    attachments: [{ id: "other", name: "other.txt", url: "data:text/plain;base64,dHdv", sizeBytes: 3 }] }
  routes("@/lib/commentsStore").commentsStore.addComment(created.id, previous)
  const comment = async () => {
    const data = new FormData()
    for (const [k, v] of Object.entries({ requestId: created.id, authorId: "operator", authorName: "Untrusted display name",
      submissionId: "db2cda90-c0e3-43f5-a97f-c4cda8ea9ff2", content: "Saved comment text" })) data.append(k, v)
    data.append("files", new Blob(["one"], { type: "text/plain" }), "one.txt")
    return routes("@/app/api/requests/comments/route").POST(new Request("https://example.test/api/requests/comments", { method: "POST", body: data }))
  }
  assert.equal((await comment()).status, 201)
  const message = messages.at(-1)
  assert.match(message.html, /Saved comment text/)
  assert.match(message.html, /Saved actor operator/)
  assert.ok(!message.html.includes("Untrusted display name"))
  assert.deepEqual(message.attachments.filter(a => !a.cid).map(a => a.filename), ["one.txt"])
  assert.equal((await comment()).status, 200)
  assert.equal(messages.length, start + 4)
})

test("completing a linked HR letter records one ready comment and routes it through Travel", async () => {
  const authPath = path.join(dir, "request-events-session.cjs")
  require(authPath).session = { user: { id: "hr", email: staff.hr, name: "HR operator", role: roles.hr, permissions: ["read", "update_status"] } }
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { requestStore } = routes("@/lib/requestStore")
  const { commentsStore } = routes("@/lib/commentsStore")
  const timestamp = new Date().toISOString()
  const create = (module, letter) => requestStore.create({ ...request(module, letter), requesterId: "requester",
    createdAt: timestamp, statusHistory: [], commentHistory: [] })
  const parent = create("travel", true)
  const letter = create("hr_travel_letter")
  requestStore.upsert({ ...parent, payload: { ...parent.payload, linkedHrLetterRequestId: letter.id } })
  const completed = { ...letter, status: "completed", updatedAt: "2032-01-01T10:00:00Z",
    payload: { ...letter.payload, linkedTravelRequestId: parent.id } }
  const save = () => routes("@/app/api/requests/route").POST(new Request("https://example.test/api/requests", {
    method: "POST", body: JSON.stringify({ request: completed }),
  }))
  const start = messages.length
  assert.equal((await save()).status, 200)
  assert.equal((await save()).status, 200)
  const ready = messages.slice(start).filter(m => m.headers?.["X-ARP-Request-ID"] === parent.id)
  assert.equal(ready.length, 1)
  assert.match(ready[0].html, /HR Letter is ready/)
  assert.equal(ready[0].smtpUser, help)
  audience(ready[0], [owner, manager, copy], [hr, staff.hr])
  assert.equal(commentsStore.getComments(parent.id).filter(c => c.content.startsWith("HR Letter is ready")).length, 1)
})

test("every portal configuration test uses the saved live transport and tester address", async t => {
  const authPath = path.join(dir, "test-mail-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => ({user:{role:'Full Access',permissions:['*'],email:'tester@example.test'}})")
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const testMail = body => routes("@/app/api/notifications/test-email/route").POST({ json: async () => body })
  const { sendPortalTestEmail, sendRequestUpdateEmail } = routes("@/lib/emailService")
  const { validateEmailConfig } = routes("@/lib/emailConfig")
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  t.after(() => write("email-config", config))
  for (const [portal, module] of Object.entries({ admin: "general", hr: "hr_general", finance: "finance_reimbursement" })) {
    for (const method of ["gmail_app_password", "smtp_relay", "gmail_oauth2", "ses"]) {
      const values = { ...config.accounts[portal].values, oauth2_client_id: "id", oauth2_client_secret: "secret",
        oauth2_refresh_token: "fixture", aws_access_key: "key", aws_secret_key: "fixture", aws_region: "eu-west-1" }
      write("email-config", { accounts: { ...config.accounts, [portal]: { method, values } } })
      assert.equal((await testMail({ functionId: portal, to: copy })).status, 200)
      const testMessage = messages.at(-1)
      audience(testMessage, ["tester@example.test"])
      await sendRequestUpdateEmail({ to: [owner], updateType: "status", requestId: "saved", requestTitle: "Fixture", module })
      const live = messages.at(-1)
      assert.equal(testMessage.from, live.from)
      assert.equal(testMessage.smtpUser, live.smtpUser)
    }
    for (const method of ["sendgrid", "brevo"]) {
      const retired = { method, values: { smtp_user: config.accounts[portal].values.smtp_user } }
      assert.ok(validateEmailConfig(portal, retired))
      write("email-config", { accounts: { ...config.accounts, [portal]: retired } })
      const before = messages.length
      assert.equal((await testMail({ functionId: portal })).status, 502)
      await assert.rejects(sendPortalTestEmail(portal, owner))
      assert.equal(messages.length, before)
    }
  }
})

test("all request SLA workers skip the Cairo weekend and recover a missed reminder once", async t => {
  // Wednesday submission, reminder on Thursday. The worker is offline all Thursday.
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2020-01-08T12:00:00Z") })
  const { runAdminSlaReminderCheck } = load("@/lib/adminSlaReminderScheduler")
  const { runRequestSlaReminderCheck } = load("@/lib/financeSlaReminderScheduler")
  const { requestStore } = load("@/lib/requestStore")
  const { slaReminderStores } = load("@/lib/financeSlaReminderStore")
  const { readAdminSlaReminders } = load("@/lib/adminSlaReminderStore")
  const settings = JSON.parse(fs.readFileSync("data/platform-settings.json", "utf8"))
  t.after(() => write("platform-settings", settings))
  write("platform-settings", { ...settings, adminSlaReminderDay: "1", financeSlaReminderDay: "1",
    peopleSlaReminderDay: "1", financeSlaWorkingDays: "2", peopleSlaWorkingDays: "2" })
  const expected = new Map()
  const create = (module, date, status) => requestStore.create({
    ...request(module), status, requesterId: "fixture", createdAt: date,
  })
  for (const [module, mailbox] of [["general", help], ["hr_general", hr], ["finance_reimbursement", ap]]) {
    for (const day of ["08", "09"]) {
      const open = create(module, "2020-01-" + day + "T12:00:00Z", "new")
      expected.set(open.id, mailbox)
    }
    create(module, "2020-01-08T12:00:00Z", "completed")
    create(module, "2020-01-08T12:00:00Z", "draft")
  }
  const before = messages.length
  async function run(instant) {
    t.mock.timers.setTime(Date.parse(instant))
    const count = runAdminSlaReminderCheck() + runRequestSlaReminderCheck("finance") + runRequestSlaReminderCheck("hr")
    await new Promise(resolve => setImmediate(resolve))
    return count
  }
  assert.equal(await run("2020-01-08T12:00:00Z"), 0)
  assert.equal(await run("2020-01-09T22:00:00Z"), 0) // Friday midnight in Cairo
  assert.equal(await run("2020-01-11T21:59:59Z"), 0) // Saturday evening in Cairo
  await assert.rejects(mail.sendAdminSlaReminderEmail({ requestId: "weekend", module: "general", requestTitle: "Fixture",
    requesterName: "Employee", status: "new", slaBasis: "submission", reminderDay: 1 }), /next Cairo working day/)
  assert.equal(messages.length, before)
  assert.equal(await run("2020-01-11T22:00:00Z"), 6) // Sunday midnight in Cairo
  assert.equal(await run("2020-01-12T12:00:00Z"), 0)
  assert.equal(await run("2020-01-13T12:00:00Z"), 0)
  const sent = messages.slice(before)
  assert.equal(sent.length, expected.size)
  assert.deepEqual(new Set(sent.map(m => m.headers["X-ARP-Request-ID"])), new Set(expected.keys()))
  for (const m of sent) audience(m, [expected.get(m.headers["X-ARP-Request-ID"])])
  for (const store of [slaReminderStores.hr, slaReminderStores.finance]) {
    const records = store.read().filter(r => expected.has(r.requestId))
    assert.deepEqual(records.map(r => r.deadlineDate).sort(), ["2020-01-12", "2020-01-13"])
    assert.ok(records.every(r => r.emailSentAt))
  }
  assert.equal(readAdminSlaReminders().filter(r => expected.has(r.requestId) && r.emailSentAt).length, 2)
})
