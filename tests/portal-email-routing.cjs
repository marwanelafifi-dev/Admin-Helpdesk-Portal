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
const requestAuthPath = path.join(dir, "request-route-session.cjs")
fs.writeFileSync(requestAuthPath, "exports.auth = async () => exports.session")
const messages = []
const transport = nodemailer.createTransport
let smtpReply = message => ({ accepted: [...message.to, ...(message.cc ?? [])], rejected: [] })
nodemailer.createTransport = options => ({ sendMail: async message => {
  messages.push({ ...message, smtpUser: options.auth.user })
  return smtpReply(message)
} })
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
write("company-data", {
  managers: [{ name: "Fixture Manager", email: manager }, { name: "Fixture Requester", email: owner }],
  authorized_managers: [{ name: "Fixture Authorized Manager", email: manager }],
})
write("email-config", { accounts: Object.fromEntries(Object.entries({ admin: help, hr, finance: financeSender })
  .map(([fn, smtp_user]) => [fn, { method: "gmail_app_password", values: { smtp_user, smtp_password: "fixture" } }])) })
write("platform-settings", { feedbackSurveyEnabled: true })
const { requestEmailRecipients } = load("@/lib/requestEmailRecipients")
const { renewalEmailRecipients } = load("@/lib/contractRenewalService")
const { deliverFeedbackSurveyForRequest } = load("@/lib/feedbackSurveyDelivery")
const { feedbackStore } = load("@/lib/feedbackStore")
const mail = load("@/lib/emailService")
const { FINANCE_REQUEST_STATUSES, financeRequestStatuses } = load("@/modules/finance/requiredDocuments")
const request = (module, letter = false) => ({
  id: "REQ-" + module, module, title: "Fixture", requesterEmail: owner, requesterName: "Employee",
  assignedToEmail: manager, adminCc: [], status: "new",
  payload: { directManagerEmail: manager, ccEmails: [copy], needsHrLetter: letter },
})
function audience(result, to, cc = []) {
  assert.deepEqual([...result.to].sort(), [...to].sort())
  assert.deepEqual([...(result.cc ?? [])].sort(), [...cc].sort())
}

test("Finance statuses show Missing Documents before Awaiting Approval when approval applies", () => {
  assert.deepEqual(FINANCE_REQUEST_STATUSES, ["new", "required_documents", "awaiting_approval", "in_progress", "completed", "cancelled"])
  const cases = [
    ["finance_reimbursement", { poOption: "no_po" }, true],
    ["finance_reimbursement", { poOption: "has_po" }, false],
    ["finance_travel_reimbursement", {}, true],
    ["finance_invoice_payment", { poOrContract: "contract" }, true],
    ["finance_invoice_payment", { poOrContract: "other" }, true],
    ["finance_invoice_payment", { poOrContract: "po", approverEmail: manager }, true],
    ["finance_invoice_payment", { poOrContract: "po" }, false],
    ["finance_invoice_payment", { poOrContract: "po", approverEmail: "not a mailbox" }, false],
    ["finance_invoice_payment", { poOrContract: "po", approverEmail: 123 }, false],
    ["finance_invoice_payment", { poOrContract: "legacy", approverEmail: manager }, false],
    ["finance_invoice_payment", {}, false],
  ]
  for (const [module, payload, requiresApproval] of cases) {
    assert.deepEqual(financeRequestStatuses({ module, payload }),
      requiresApproval ? FINANCE_REQUEST_STATUSES : FINANCE_REQUEST_STATUSES.filter(status => status !== "awaiting_approval"))
  }
})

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

test("Finance delivery settings are admin-only and change automatic copies without removing the requester, manager, or CC", async t => {
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  const users = JSON.parse(fs.readFileSync("data/users.json", "utf8"))
  const originalRoles = fs.readFileSync("data/roles.json", "utf8")
  const auth = require(requestAuthPath)
  const originalSession = auth.session
  t.after(() => {
    write("email-config", config)
    write("users", users)
    fs.writeFileSync("data/roles.json", originalRoles)
    auth.session = originalSession
  })

  const adminRoutes = require("jiti")(__filename, { alias: { "@/auth": requestAuthPath, "@": src }, cache: false })
  const { GET, PUT } = adminRoutes("@/app/api/notifications/finance-delivery/route")
  const { writeEmailConfig, readFinanceEmailPolicy } = load("@/lib/emailConfig")
  const { requestNotificationRecipients, financeSlaEmailRecipients } = load("@/lib/requestEmailRecipients")
  const { FINANCE_EMAIL_EVENTS, DEFAULT_FINANCE_EMAIL_POLICY } = load("@/lib/financeEmailPolicy")
  const save = policy => PUT(new Request("https://example.test/api/notifications/finance-delivery", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(policy),
  }))
  const disabled = Object.fromEntries(FINANCE_EMAIL_EVENTS.map(event => [event, { ap: false, team: false }]))

  auth.session = { user: { role: roles.finance, permissions: ["read"] } }
  assert.equal((await GET()).status, 403)
  assert.equal((await save(disabled)).status, 403)
  auth.session = { user: { role: "Full Access", email: staff.admin, permissions: ["*"] } }
  assert.deepEqual((await (await GET()).json()).policy, DEFAULT_FINANCE_EMAIL_POLICY)
  assert.equal((await save({ status: { ap: "false", team: false } })).status, 400)
  assert.equal((await save(disabled)).status, 200)
  assert.deepEqual(JSON.parse(fs.readFileSync("data/email-config.json", "utf8")).accounts, config.accounts)
  writeEmailConfig("finance", config.accounts.finance)
  assert.deepEqual(readFinanceEmailPolicy(), disabled)

  const record = request("finance_reimbursement")
  for (const event of ["comment", "decision", "status"]) audience(requestEmailRecipients(record, event), [owner, copy, manager])
  audience(requestEmailRecipients(record, "approval"), [manager], [owner, copy])
  audience(requestEmailRecipients(record, "submission"), [owner], [copy, manager])
  audience(requestNotificationRecipients(record, "submission"), [ap, staff.finance, owner], [copy, manager])
  audience(requestEmailRecipients(request("purchase"), "status"), [help, owner, copy, manager])
  assert.deepEqual(financeSlaEmailRecipients(record), [])

  record.payload.ccEmails = [copy, staff.finance]
  audience(requestEmailRecipients(record, "submission"), [owner], [copy, staff.finance, manager])
  audience(requestEmailRecipients(record, "approval", staff.finance), [staff.finance], [owner, copy])
  const assigned = { ...record, payload: request(record.module).payload, assignedToId: "finance", assignedToEmail: staff.finance }
  audience(requestEmailRecipients(assigned, "assignment"), [])
  audience(requestEmailRecipients({ ...assigned, assignedToId: undefined, assignedToEmail: manager }, "assignment"), [manager])

  const scopedRole = "Finance Team - Limited"
  write("roles", [{ id: "finance", name: roles.finance, permissions: ["read"] }, { id: "limited", name: scopedRole, permissions: ["read_own"] }])
  write("users", [
    ...users,
    { id: "restricted", email: "limited@example.test", role: scopedRole, active: true },
    { id: "inactive", email: "inactive@example.test", role: roles.finance, active: false },
  ])
  const enabled = { ...disabled, comment: { ap: true, team: true }, approval: { ap: false, team: true }, sla: { ap: false, team: true } }
  assert.equal((await save(enabled)).status, 200)
  const reopened = request(record.module)
  audience(requestEmailRecipients(reopened, "comment"), [owner, copy, manager, ap, staff.finance])
  audience(requestEmailRecipients(reopened, "approval"), [manager], [owner, copy, staff.finance])
  audience(requestEmailRecipients(reopened, "status"), [owner, copy, manager])
  assert.deepEqual(financeSlaEmailRecipients(reopened), [staff.finance])
  const before = messages.length
  await load("@/lib/requestEventEmail").notifySavedComment(reopened, { content: "Fixture comment", author: { name: "Fixture" } }, "https://example.test")
  assert.equal(messages.length, before + 1)
  audience(messages.at(-1), [owner, copy, manager, ap, staff.finance])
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

test("manager decisions use the correct company roster and reject the requester's mailbox", () => {
  const { resolveRequestManagerEmail } = load("@/lib/requestManager")
  const from = (module, payload) => resolveRequestManagerEmail({ ...request(module), payload })
  assert.equal(from("purchase", { directManager: "Fixture Manager", directManagerEmail: copy }), manager)
  assert.equal(from("shipping", { approvers: { directManager: { name: "Fixture Manager", email: copy } } }), manager)
  assert.equal(from("finance_travel_reimbursement", { authorizedManager: "Fixture Authorized Manager", directManagerEmail: owner }), manager)
  assert.equal(from("finance_travel_reimbursement", { authorizedManager: "Fixture Manager" }), undefined)
  assert.equal(from("finance_reimbursement", { directManager: "Fixture Requester" }), undefined)
  assert.equal(from("finance_invoice_payment", { poOrContract: "po", approverEmail: copy }), copy)
  assert.equal(from("finance_invoice_payment", { poOrContract: "po", approverEmail: owner }), undefined)
})

test("legacy HR Travel Letter conversion is canonical and idempotent", async t => {
  const authPath = requestAuthPath
  require(authPath).session = { user: { id: "requester", email: owner, role: "Full Access", permissions: ["*"] } }
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { POST } = routes("@/app/api/requests/route")
  const { requestStore } = routes("@/lib/requestStore")
  const source = requestStore.create({ ...request("travel", true), status: "in_progress" })
  const legacy = {
    id: "HRLTR-1770000000000-fixture", module: "hr_travel_letter", status: "completed",
    title: "Legacy HR Letter", payload: { linkedTravelRequestId: source.id, letterApprovedBy: "Old data" },
    statusHistory: [{ status: "completed", changedBy: "Legacy browser", changedAt: "2026-02-02T00:00:00Z" }],
  }
  const post = () => POST(new Request("https://example.test/api/requests", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request: legacy }),
  }))
  const settings = JSON.parse(fs.readFileSync("data/platform-settings.json", "utf8"))
  t.after(() => write("platform-settings", settings))
  const notificationsFile = path.join("data", "notifications.json")
  const previousNotifications = fs.existsSync(notificationsFile)
    ? JSON.parse(fs.readFileSync(notificationsFile, "utf8")) : []
  t.after(() => write("notifications", previousNotifications))
  assert.equal((await post()).status, 409)
  assert.equal(requestStore.get(source.id).payload.linkedHrLetterRequestId, undefined)
  write("platform-settings", { ...settings, supportFunctionAvailability: { people: { enabled: true } } })
  const response = await post()
  assert.equal(response.status, 200)
  const { request: letter } = await response.json()
  assert.match(letter.id, /^HR-LTR-/)
  assert.equal(letter.status, "new")
  assert.equal(letter.statusHistory[0].changedBy, "System")
  assert.equal(letter.payload.letterApprovedBy, null)
  assert.equal(requestStore.get(source.id).payload.linkedHrLetterRequestId, letter.id)
  assert.equal((await (await post()).json()).request.id, letter.id)
  requestStore.remove(letter.id)
  requestStore.remove(source.id)
})

test("Authorized Finance and Administration staff can change status before manager approval", async () => {
  const authPath = requestAuthPath
  require(authPath).session = { user: { id: "operator", email: staff.admin, role: "Full Access", permissions: ["*"] } }
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { POST } = routes("@/app/api/requests/route")
  const { requestStore } = routes("@/lib/requestStore")
  const post = (request, status) => POST(new Request("https://example.test/api/requests", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation: "update_status", transition: { id: request.id, previousStatus: request.status, status } }),
  }))
  const cases = [["finance_travel_reimbursement", "completed"], ["shipping", "in_customs"], ["purchase", "delivered"]]
  for (const [module, status] of cases) {
    const waiting = requestStore.create({ ...request(module), status: "awaiting_approval", statusHistory: [] })
    assert.equal((await post(waiting, status)).status, 200)
    const processed = requestStore.get(waiting.id)
    assert.equal(processed.status, status)
    assert.equal(processed.statusHistory.length, 1)
    assert.equal(processed.statusHistory[0].comment, undefined)
    assert.equal((await post(waiting, status)).status, 409)
    const approved = requestStore.create({
      ...request(module), status: "in_progress",
      statusHistory: [{ status: "in_progress", changedBy: manager, changedAt: "2026-01-01T00:00:00Z",
        comment: module === "finance_travel_reimbursement" ? "Approved by Authorized Manager" : "Approved by Direct Manager" }],
    })
    assert.equal((await post(approved, status)).status, 200)
    const processedAfterApproval = requestStore.get(approved.id)
    assert.equal(processedAfterApproval.status, status)
    assert.deepEqual(processedAfterApproval.statusHistory[0], approved.statusHistory[0])
    requestStore.remove(waiting.id)
    requestStore.remove(approved.id)
  }
})

test("the bulk feedback queue and submission cover only the caller's unrated requests in the selected portal", async t => {
  const authPath = requestAuthPath
  require(authPath).session = { user: { id: "requester", email: owner, role: "Full Access", permissions: ["*"] } }
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { GET, POST } = routes("@/app/api/feedback/overall/route")
  const { requestStore } = routes("@/lib/requestStore")
  const create = (module, status, requesterEmail = owner) => {
    const record = requestStore.create({ ...request(module), requesterEmail, status })
    t.after(() => requestStore.remove(record.id))
    return record.id
  }
  const awaiting = create("finance_invoice_payment", "completed")
  const rated = create("finance_invoice_payment", "completed")
  const otherOwner = create("finance_invoice_payment", "completed", manager)
  const open = create("finance_invoice_payment", "in_progress")
  const people = create("hr_general", "delivered")
  const survey = feedbackStore.createSurvey({ requestId: rated, requesterEmail: owner, requesterName: "Employee", requestTitle: "Rated", module: "finance_invoice_payment" })
  feedbackStore.submitResponse(survey.id, 4, "")
  const url = "https://example.test/api/feedback/overall"
  const list = async functionId => {
    const response = await GET(new Request(url + "?function=" + functionId))
    assert.equal(response.status, 200)
    return (await response.json()).requests.map(item => item.id)
  }
  assert.deepEqual(await list("finance"), [awaiting])
  assert.deepEqual(await list("hr"), [people])
  const submit = () => POST(new Request(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ function: "finance", requestIds: [awaiting, rated, otherOwner, open, people], rating: 5 }),
  }))
  const result = await submit()
  assert.equal(result.status, 200)
  assert.deepEqual((await result.json()).coveredRequestIds, [awaiting])
  assert.deepEqual(await list("finance"), [])
  assert.deepEqual(await list("hr"), [people])
  assert.equal((await submit()).status, 409)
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
  saveNotification({ ...third, sentAt: "2026-12-01T08:00:00Z", decisionDeadline: "2026-12-04" })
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

test("a changed manager gets a replacement final notice and a fresh Cairo decision deadline", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-09T08:00:00Z") })
  const { replaceEmployees, saveCycle, saveNotification, readRenewalStore, recordRenewalDecision } = load("@/lib/contractRenewalStore")
  const { runContractRenewalNotifications } = load("@/lib/contractRenewalService")
  const { finalRenewalNoticesForManager, isRenewalDecisionClosed } = load("@/lib/contractRenewals")
  const initial = readRenewalStore()
  t.after(() => write("contract-renewals", initial))
  const env = { NOTIFICATIONS_DRY_RUN: "false", NOTIFICATIONS_REDIRECT_TO: "", AUTH_SECRET: "synthetic-portal-test-key-for-mocked-email" }
  for (const [name, value] of Object.entries(env)) {
    const original = process.env[name]
    t.after(() => { if (original === undefined) delete process.env[name]; else process.env[name] = original })
    process.env[name] = value
  }
  const replacement = "new.manager@example.test", alias = "manager.alias@example.test"
  const employee = { email: owner, fullName: "Employee", managerEmail: alias, startDate: "2025-12-09", isActive: true, renewalRequired: true }
  const newManager = { email: replacement, aliases: [alias], fullName: "Replacement", isActive: true, renewalRequired: false }
  const cycle = { id: "reassigned-renewal", employeeEmail: owner, baseDate: employee.startDate, contractEnd: "2026-12-08", notice1: "2026-09-09", notice2: "2026-09-16", notice3: "2026-09-19", status: "overdue" }
  replaceEmployees([employee, newManager], {})
  saveCycle(cycle)
  saveNotification({ id: "previous-manager-notice", cycleId: cycle.id, stage: "notice_3", channel: "email", status: "sent", to: manager, cc: [], sentAt: "2026-12-06T08:00:00Z", decisionDeadline: "2026-12-09" })

  assert.equal(await runContractRenewalNotifications(undefined, cycle.id), 1)
  const { employees, notifications } = readRenewalStore()
  const current = finalRenewalNoticesForManager(cycle.id, notifications, replacement, employees)
  assert.equal(notifications.filter(n => n.cycleId === cycle.id && n.stage === "notice_3").length, 2)
  assert.equal(current[0].managerEmail, replacement)
  assert.equal(current[0].decisionDeadline, "2026-12-12")
  assert.ok(messages.some(message => message.to.includes(replacement) && message.subject.includes("Third Notification")))
  assert.equal(isRenewalDecisionClosed(cycle, current, "2026-12-12"), false)
  assert.equal(isRenewalDecisionClosed(cycle, current, "2026-12-13"), true)
  replaceEmployees([{ ...employee, managerEmail: replacement }, newManager], {})
  assert.equal(await runContractRenewalNotifications(undefined, cycle.id), 0)
  assert.equal(recordRenewalDecision(cycle.id, "renew", manager, undefined, "manager"), null)
  assert.equal(recordRenewalDecision(cycle.id, "renew", replacement, undefined, "manager").decision, "renew")
})

test("request and comment attachment routes apply the safe preview policy", async () => {
  const authPath = path.join(dir, "attachment-preview-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => ({ user: { role: 'Full Access', email: 'staff@example.test' } })")
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { requestStore } = routes("@/lib/requestStore")
  const { commentsStore } = routes("@/lib/commentsStore")
  const { POST: upload } = routes("@/app/api/requests/[id]/attachments/upload/route")
  const { GET: preview } = routes("@/app/api/requests/[id]/attachments/[index]/route")
  const { GET: openComment } = routes("@/app/api/requests/[id]/comments/attachments/[attachmentId]/open/route")
  const source = request("general")
  const data = "data:text/html;base64," + Buffer.from("Attachment fixture").toString("base64")
  const saved = requestStore.create({ ...source, payload: { attachments: [{ id: "legacy-preview", name: "legacy.html", url: data }] } })
  const comment = commentsStore.addComment(saved.id, {
    id: "preview-comment", content: "Fixture", authorId: "fixture", createdAt: new Date().toISOString(),
    attachments: [{ id: "comment-preview", name: "comment.html", url: data, sizeBytes: 18 }],
  })
  assert.equal(comment.id, "preview-comment")
  const uploadFile = async (name, type) => {
    const form = new FormData()
    form.set("file", new File(["Attachment fixture"], name, { type }))
    const response = await upload(new Request("https://example.test", { method: "POST", body: form }), { params: Promise.resolve({ id: saved.id }) })
    assert.equal(response.status, 200)
    return (await response.json()).id
  }
  const modern = await uploadFile("upload.svg", "image/svg+xml")
  const safe = await uploadFile("readme.txt", "text/plain")
  const requestPreview = index => preview(new Request("https://example.test"), { params: Promise.resolve({ id: saved.id, index }) })
  const blockedPreviews = await Promise.all([
    requestPreview(modern), requestPreview("legacy-preview"), openComment(new Request("https://example.test"), {
      params: Promise.resolve({ id: saved.id, attachmentId: "comment-preview" }),
    }),
  ])
  for (const response of blockedPreviews) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("Content-Type"), "application/octet-stream")
    assert.match(response.headers.get("Content-Disposition"), /^attachment;/)
  }
  const safePreview = await requestPreview(safe)
  assert.equal(safePreview.headers.get("Content-Type"), "text/plain")
  assert.match(safePreview.headers.get("Content-Disposition"), /^inline;/)
})

test("audit cleanup removes only visible test email logs and preserves operational records", async t => {
  const authPath = path.join(dir, "manual-renewal-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => exports.session")
  const auth = require(authPath)
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const { GET, POST } = routes("@/app/api/contract-renewals/route")
  const { readRenewalStore } = routes("@/lib/contractRenewalStore")
  const clear = () => POST(new Request("https://example.test/api/contract-renewals", {
    method: "POST", body: JSON.stringify({ action: "clear_test_email_logs" }),
  }))
  const snapshot = readRenewalStore()
  t.after(() => write("contract-renewals", snapshot))
  const log = (id, cycleId, status, channel = "email") => ({ id, cycleId, status, channel, stage: "notice_1", to: manager, cc: [] })
  const live = ["sent", "pending", "failed"].map(status => log(status, "live", status))
  const retained = [...live, log("bell", "preview-private", "sent", "in_app"), log("preview-bell", "live", "dry_run", "in_app")]
  const privateTest = log("private", "preview-private", "sent")
  const seeded = { ...snapshot, manualEmployees: [{ cycle: { id: "manual" } }],
    tests: [{ id: "preview-manual", cycleId: "manual", decision: "renew" }],
    notifications: [...retained, privateTest, log("dry", "live", "dry_run"), log("manual-test", "preview-manual", "failed")] }
  write("contract-renewals", seeded)
  auth.session = { user: { role: "Employee" } }
  assert.equal((await clear()).status, 403)
  assert.deepEqual(readRenewalStore(), seeded)
  auth.session = { user: { role: roles.hr, email: staff.hr, permissions: ["update_status"] } }
  assert.equal((await GET()).status, 403)
  assert.equal((await clear()).status, 403)
  auth.session.user.permissions = ["page:hr-contract-renewals"]
  assert.equal((await GET()).status, 200)
  assert.equal((await clear()).status, 403)
  auth.session.user.permissions.push("update_status")
  assert.deepEqual(await (await clear()).json(), { deleted: 2 })
  assert.deepEqual(readRenewalStore().notifications, [...retained, privateTest])
  auth.session = { user: { role: "Full Access", email: "marwan.elafifi@si-ware.com" } }
  assert.deepEqual(await (await clear()).json(), { deleted: 1 })
  assert.deepEqual(await (await clear()).json(), { deleted: 0 })
  assert.deepEqual(readRenewalStore(), { ...seeded, notifications: retained })
})

test("manual renewal employees survive sync, send only to the tester, and can be removed from either tab", async t => {
  const authPath = path.join(dir, "manual-renewal-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => exports.session")
  const auth = require(authPath)
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const api = routes("@/app/api/contract-renewals/route")
  const store = routes("@/lib/contractRenewalStore")
  const service = routes("@/lib/contractRenewalService")
  const { renewalTestRecipient: tester } = routes("@/lib/contractRenewalTest")
  const post = (action, fields = {}) => api.POST(new Request("https://example.test/api/contract-renewals", {
    method: "POST", body: JSON.stringify({ action, ...fields }),
  }))
  const snapshot = store.readRenewalStore()
  t.after(() => write("contract-renewals", snapshot))
  const secret = process.env.AUTH_SECRET
  process.env.AUTH_SECRET = "manual-renewal-fixture-secret-for-mocked-mail"
  t.after(() => { if (secret === undefined) delete process.env.AUTH_SECRET; else process.env.AUTH_SECRET = secret })
  const fields = { employee: { employeeId: "TEST-11", fullName: "Manual employee", department: "Testing", startDate: "2026-01-01" } }
  auth.session = { user: { id: "outsider", role: "Employee" } }
  assert.equal((await post("add_manual_employee", fields)).status, 403)
  auth.session = { user: { id: "operator", role: "Full Access", email: tester } }
  assert.equal((await post("add_manual_employee", { employee: { ...fields.employee, startDate: "2026-02-31" } })).status, 400)
  const response = await post("add_manual_employee", fields)
  assert.equal(response.status, 201)
  const { cycle } = await response.json()
  assert.equal(cycle.contractEnd, "2026-12-31")
  assert.equal((await post("add_manual_employee", fields)).status, 400)
  store.replaceEmployees(snapshot.employees, {})
  assert.equal(store.readRenewalStore().manualEmployees.length, 1)
  assert.ok(!store.readRenewalStore().cycles.some(c => c.id === cycle.id))
  const before = messages.length
  assert.equal(await service.runContractRenewalNotifications("2026-12-09", cycle.id), 0)
  await service.runRenewalHrFollowups("2026-12-09", cycle.id)
  assert.equal(messages.length, before)
  const delivery = await post("test_delivery", { cycleId: cycle.id })
  assert.equal(delivery.status, 200, await delivery.text())
  assert.equal(messages.length, before + 3)
  for (const email of messages.slice(before)) audience(email, [tester], [])
  const test = store.readRenewalStore().tests.find(t => t.cycleId === cycle.id)
  assert.ok(store.recordRenewalTestDecision(test.id, "renew", tester, "Looks good"))
  assert.equal(await service.notifyRenewalOutcome(test.id, fields.employee.fullName, tester, true), "sent")
  audience(messages.at(-1), [tester], [])
  assert.equal(store.completeRenewalTest(test.id, "2027-01-01", tester).newRenewalDate, "2027-01-01")
  auth.session = { user: { id: "hr", role: roles.hr, email: staff.hr, permissions: ["page:hr-contract-renewals", "update_status"] } }
  assert.ok((await (await api.GET()).json()).tests.some(t => t.id === test.id))
  assert.equal((await post("test_delivery", { cycleId: cycle.id })).status, 403)
  assert.equal((await post("delete_manual_decision", { cycleId: cycle.id, decisionId: "stale" })).status, 400)
  assert.equal((await post("delete_manual_decision", { cycleId: cycle.id, decisionId: test.id })).status, 200)
  assert.ok(store.readRenewalStore().manualEmployees.length)
  assert.equal(store.recordRenewalTestDecision(test.id, "renew", tester, ""), false)
  assert.equal((await post("delete_manual_employee", { cycleId: "renewal-fixture" })).status, 400)
  assert.equal((await post("delete_manual_employee", { cycleId: cycle.id })).status, 200)
  assert.equal(store.readRenewalStore().manualEmployees.length, 0)
  assert.deepEqual(store.readRenewalStore().cycles, snapshot.cycles)
  assert.ok(store.readRenewalStore().notifications.some(n => n.cycleId === test.id))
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
  const originalRoles = fs.readFileSync("data/roles.json", "utf8")
  const originalSmtpReply = smtpReply
  const before = messages.length
  const run = async date => {
    t.mock.timers.setTime(Date.parse(date + "T10:00:00Z"))
    runFinanceSlaReminderCheck()
    await new Promise(resolve => setImmediate(resolve))
  }
  write("platform-settings", { feedbackSurveyEnabled: true, financeSlaWorkingDays: 4, financeSlaReminderDay: 1 })
  requestStore.create({ ...request("finance_reimbursement"), createdAt: "2026-12-09T10:00:00Z", requesterId: "requester" })
  try {
    const { DEFAULT_FINANCE_EMAIL_POLICY } = load("@/lib/financeEmailPolicy")
    write("email-config", { ...config, financeDelivery: { ...DEFAULT_FINANCE_EMAIL_POLICY, sla: { ap: false, team: false } } })
    await run("2026-12-10")
    assert.equal(messages.length, before)
    assert.equal(readFinanceSlaReminders()[0].emailSentAt, undefined)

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

    write("roles", [{ id: "finance", name: roles.finance, permissions: ["read"] }])
    write("email-config", { ...config, financeDelivery: { ...DEFAULT_FINANCE_EMAIL_POLICY, sla: { ap: true, team: true } } })
    const next = requestStore.create({ ...request("finance_reimbursement"), createdAt: "2026-12-14T08:00:00Z", requesterId: "requester" })
    smtpReply = () => ({ accepted: [ap], rejected: [staff.finance], rejectedErrors: [{ recipient: staff.finance, responseCode: 550 }] })
    await run("2026-12-15")
    audience(messages.at(-1), [ap, staff.finance])
    const reminder = () => readFinanceSlaReminders().find(item => item.requestId === next.id)
    assert.deepEqual(reminder().emailDeliveredTo, [ap])
    assert.equal(reminder().emailSentAt, undefined)
    smtpReply = originalSmtpReply
    await run("2026-12-16")
    audience(messages.at(-1), [staff.finance])
    assert.ok(reminder().emailSentAt)
  } finally {
    write("email-config", config)
    fs.writeFileSync("data/roles.json", originalRoles)
    smtpReply = originalSmtpReply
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
  fs.writeFileSync(authPath, "exports.auth = async () => ({ user: exports.token })")
  const auth = require(authPath)
  const api = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })("@/app/api/admin/settings/route")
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
    assert.equal((await send(save("finance_invoice_payment", { poOrContract: "legacy", directManagerEmail: manager }).id)).status, 400)
    assert.equal((await send(save("finance_travel_reimbursement", { authorizedManager: manager }, "new").id)).status, 409)
    assert.equal(messages.length, before)
  } finally {
    if (previousSecret === undefined) delete process.env.AUTH_SECRET
    else process.env.AUTH_SECRET = previousSecret
  }
})

test("saved request events dispatch once with a server actor and only their own attachments", async () => {
  const authPath = requestAuthPath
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
  assert.equal(created.requesterName, "Saved actor requester")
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
  const authPath = requestAuthPath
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
  requestStore.upsert({ ...letter, payload: { ...letter.payload, linkedTravelRequestId: parent.id } })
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

test("saved decisions recover per mailbox and only the owning team can retry an uncertain send", async t => {
  const { requestStore } = load("@/lib/requestStore")
  const { makeDecisionEmail, deliverDecision, recoverDecisionEmails } = load("@/lib/approvalNotify")
  const normal = smtpReply
  t.after(() => { smtpReply = normal })
  function save() {
    const saved = requestStore.create({ ...request("travel", true), status: "awaiting_approval", statusHistory: [] })
    const id = crypto.randomUUID()
    requestStore.transitionIfStatus(saved.id, ["awaiting_approval"], current => ({
      ...current, status: "in_progress", updatedAt: new Date().toISOString(), adminCc: [ap],
      statusHistory: [{ status: "in_progress", changedBy: manager, changedAt: new Date().toISOString(), comment: "Approved by Authorized Manager" }],
    }), record => makeDecisionEmail(record, id, "approved", manager, "Manager"))
    return { requestId: saved.id, id }
  }
  const { requestId, id } = save()
  const job = () => requestStore.decisionJobs(requestId)[0]
  const recipient = email => job().recipients.find(r => r.email === email)
  assert.equal(job().recipients.every(r => r.status === "pending"), true)
  assert.equal(requestStore.get(requestId).decisionEmailJobs, undefined)
  requestStore.upsert({ ...requestStore.get(requestId), decisionEmailJobs: [] })
  assert.equal(job().id, id)
  // No immediate send took place. Startup recovers the saved intent once.
  const before = messages.length
  smtpReply = m => ({ accepted: [...m.to, ...m.cc].filter(address => ![hr, copy, staff.hr].includes(address)),
    rejected: [hr, copy, staff.hr], rejectedErrors: [hr, copy, staff.hr].map(email =>
      ({ recipient: email, responseCode: email === copy ? 550 : 450 })) })
  await Promise.all([recoverDecisionEmails(), recoverDecisionEmails()])
  assert.equal(messages.length, before + 1)
  assert.equal(recipient(manager).status, "accepted")
  assert.equal(recipient(hr).status, "temporary")
  assert.equal(recipient(copy).status, "failed")
  const savedHistory = requestStore.get(requestId).statusHistory
  const users = JSON.parse(fs.readFileSync("data/users.json", "utf8"))
  t.after(() => write("users", users))
  write("users", users.filter(u => u.email !== staff.hr))
  requestStore.editDecision(requestId, id, j => { j.retryAt = new Date(0).toISOString(); return true })
  smtpReply = normal
  await recoverDecisionEmails()
  audience(messages.at(-1), [], [hr])
  assert.equal(recipient(staff.hr).status, "excluded")
  const afterRetry = messages.length
  await recoverDecisionEmails()
  assert.equal(messages.length, afterRetry)
  const audit = JSON.parse(fs.readFileSync("data/audit-log.json", "utf8")).find(e =>
    e.targetId === requestId && e.action === "email_failed")
  assert.ok(audit.details.includes(manager + ": accepted"))
  assert.ok(audit.details.includes(hr + ": temporary"))

  // A process disappeared after claiming an SMTP attempt. Its outcome is unknown.
  requestStore.editDecision(requestId, id, j => {
    j.attemptId = "interrupted"; j.leaseUntil = 0
    j.recipients.find(r => r.email === copy).status = "sending"
    return true
  })
  await recoverDecisionEmails()
  assert.equal(recipient(copy).status, "unconfirmed")
  assert.equal(messages.length, afterRetry)
  const authPath = path.join(dir, "outcome-session.cjs")
  fs.writeFileSync(authPath, "exports.auth = async () => exports.session")
  const fixture = require(authPath)
  const routes = require("jiti")(__filename, { alias: { "@/auth": authPath, "@": src }, cache: false })
  const endpoint = routes("@/app/api/requests/[id]/outcome-email/route")
  const context = { params: Promise.resolve({ id: requestId }) }
  const post = (confirmUnconfirmed, attempts = 1) => endpoint.POST(new Request("https://example.test/api/outcome", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jobId: id, email: copy, attempts, confirmUnconfirmed }),
  }), context)
  fixture.session = { user: { role: roles.finance, email: copy, permissions: ["read"] } }
  assert.equal((await endpoint.GET(null, context)).status, 403)
  assert.equal((await post(true)).status, 403)
  fixture.session = { user: { role: roles.admin, email: staff.admin, permissions: ["read"] } }
  assert.equal((await endpoint.GET(null, context)).status, 200)
  assert.equal((await post(false)).status, 409)
  assert.equal((await post(true)).status, 200)
  audience(messages.at(-1), [copy])
  assert.equal((await post(true)).status, 409)
  assert.equal(messages.length, afterRetry + 1)
  assert.deepEqual(requestStore.get(requestId).statusHistory, savedHistory)
  assert.equal(requestStore.get(requestId).status, "in_progress")

  const next = save()
  smtpReply = () => { throw Object.assign(new Error("connection lost"), { code: "ECONNECTION", command: "CONN" }) }
  await deliverDecision(next.requestId, next.id)
  assert.ok(requestStore.decisionJobs(next.requestId)[0].recipients.every(r => r.status === "unconfirmed"))
  const last = messages.length
  await recoverDecisionEmails()
  assert.equal(messages.length, last)
})

test("Finance holds an outcome when its sender is unavailable and overlapping workers only claim it once", async t => {
  const { requestStore } = load("@/lib/requestStore")
  const { makeDecisionEmail, deliverDecision } = load("@/lib/approvalNotify")
  const config = JSON.parse(fs.readFileSync("data/email-config.json", "utf8"))
  t.after(() => write("email-config", config))
  const record = requestStore.create({ ...request("finance_reimbursement"), status: "awaiting_approval" })
  const id = crypto.randomUUID()
  requestStore.transitionIfStatus(record.id, ["awaiting_approval"], r => ({ ...r, status: "cancelled" }),
    r => makeDecisionEmail(r, id, "rejected", manager, "Manager", "Correction needed"))
  const { finance, ...others } = config.accounts
  write("email-config", { accounts: others })
  const before = messages.length
  for (let attempt = 1; attempt <= 3; attempt++) {
    await deliverDecision(record.id, id)
    const job = requestStore.decisionJobs(record.id)[0]
    assert.ok(job.recipients.every(r => r.attempts === attempt && r.status === (attempt === 3 ? "failed" : "temporary")))
    if (attempt < 3) {
      assert.ok(Date.parse(job.retryAt) > Date.now())
      requestStore.editDecision(record.id, id, j => { j.retryAt = new Date(0).toISOString(); return true })
    }
  }
  assert.equal(messages.length, before)
  write("email-config", config)
  const script = `
    const { createRequire } = require("node:module")
    const use = createRequire(process.argv[1])
    const fs = require("node:fs")
    const [src, requestId, jobId, email] = process.argv.slice(2)
    use("nodemailer").createTransport = options => ({ sendMail: async msg => {
      fs.appendFileSync("deliveries.jsonl", JSON.stringify([options.auth.user, msg.to, msg.cc]) + "\\n")
      await new Promise(resolve => setTimeout(resolve, 100))
      return { accepted: [...msg.to, ...msg.cc] }
    } })
    const load = use("jiti")(process.argv[1], { alias: { "@": src }, cache: false })
    load("@/lib/approvalNotify").deliverDecision(requestId, jobId, {email, attempts:3, confirmUnconfirmed:false})
      .catch(err => { console.error(err); process.exitCode = 1 })
  `
  const exec = require("node:util").promisify(require("node:child_process").execFile)
  const run = () => exec(process.execPath, ["-e", script, __filename, src, record.id, id, ap], { cwd: dir })
  await Promise.all([run(), run()])
  const deliveries = fs.readFileSync("deliveries.jsonl", "utf8").trim().split("\n").map(line => JSON.parse(line))
  assert.deepEqual(deliveries, [[finance.smtp_user || finance.values.smtp_user, [ap], []]])
  assert.equal(requestStore.decisionJobs(record.id)[0].recipients.find(r => r.email === ap).status, "accepted")
  assert.equal(requestStore.get(record.id).status, "cancelled")
})

test("Finance Missing Documents notifies only the requester and resumes the SLA after their attachment or a Finance status change", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-14T08:00:00Z") })
  const auth = require(requestAuthPath)
  const originalSession = auth.session
  const settings = fs.readFileSync("data/platform-settings.json", "utf8")
  const users = JSON.parse(fs.readFileSync("data/users.json", "utf8"))
  const routes = require("jiti")(__filename, { alias: { "@/auth": requestAuthPath, "@": src }, cache: false })
  const { POST } = routes("@/app/api/requests/route")
  const { POST: postComment } = routes("@/app/api/requests/comments/route")
  const { requestStore } = routes("@/lib/requestStore")
  const { runFinanceSlaReminderCheck } = routes("@/lib/financeSlaReminderScheduler")
  const { readFinanceSlaReminders } = routes("@/lib/financeSlaReminderStore")
  const record = requestStore.create({
    ...request("finance_reimbursement"), requesterId: "documents-requester", status: "new",
    createdAt: "2026-12-13T10:00:00Z", payload: { poOption: "has_po", ccEmails: [copy] },
  })
  const general = requestStore.create(request("general"))
  t.after(() => {
    requestStore.remove(record.id)
    requestStore.remove(general.id)
    fs.writeFileSync("data/platform-settings.json", settings)
    write("users", users)
    auth.session = originalSession
  })
  write("users", [...users, { id: "documents-requester", email: owner, name: "Requester", role: "Requester - Si-Ware", active: true }])
  write("platform-settings", { ...JSON.parse(settings), financeSlaWorkingDays: 4, financeSlaReminderDay: 1 })
  const financeActor = { id: "finance", email: staff.finance, role: "Full Access", permissions: ["*"] }
  const requesterActor = { id: "documents-requester", name: "Requester", email: owner, role: "Requester - Si-Ware", permissions: ["read_own"] }
  auth.session = { user: financeActor }
  const transition = (id, previousStatus, status) => POST(new Request("https://example.test/api/requests", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation: "update_status", transition: { id, previousStatus, status } }),
  }))
  const submission = "d48f29e5-b4b6-421a-878c-0e711024b114"
  const comment = (content, file, submissionId) => {
    const form = new FormData()
    form.append("requestId", record.id)
    form.append("authorId", auth.session.user.id)
    form.append("content", content)
    if (file) form.append("files", new File(["fixture"], file, { type: "text/plain" }))
    if (submissionId) form.append("submissionId", submissionId)
    return postComment(new Request("https://example.test/api/requests/comments", { method: "POST", body: form }))
  }
  assert.equal((await transition(general.id, "new", "required_documents")).status, 400)
  const before = messages.length
  assert.equal((await transition(record.id, "new", "required_documents")).status, 200)
  assert.equal(requestStore.get(record.id).statusHistory.at(-1).comment, undefined)
  const action = messages.slice(before).find(message => message.headers?.["X-ARP-Update-Type"] === "required_documents")
  audience(action, [owner])
  assert.match(action.subject, /Action required/)
  assert.match(action.html, /Missing Documents/)
  assert.match(action.html, /Comments tab/)
  assert.match(action.html, /\?tab=comments/)
  const notices = JSON.parse(fs.readFileSync("data/notifications.json", "utf8")).filter(notice => notice.requestId === record.id && notice.title.startsWith("Action required: Missing Documents"))
  assert.deepEqual(notices.map(notice => notice.userId), ["documents-requester"])

  assert.equal((await comment("Please provide the signed invoice.", "finance-example.txt")).status, 201)
  assert.equal(requestStore.get(record.id).status, "required_documents")
  auth.session = { user: requesterActor }
  assert.equal((await comment("I will send it shortly.")).status, 201)
  assert.equal(requestStore.get(record.id).status, "required_documents")

  t.mock.timers.setTime(Date.parse("2026-12-15T08:00:00Z"))
  runFinanceSlaReminderCheck()
  assert.equal(readFinanceSlaReminders().some(item => item.requestId === record.id), false)

  t.mock.timers.setTime(Date.parse("2026-12-16T08:00:00Z"))
  const upload = await comment("The document is attached.", "signed-invoice.txt", submission)
  assert.equal(upload.status, 201)
  assert.equal((await upload.json()).resumedRequest.status, "new")
  runFinanceSlaReminderCheck()
  await new Promise(resolve => setImmediate(resolve))
  const reminder = readFinanceSlaReminders().find(item => item.requestId === record.id)
  assert.equal(reminder.deadlineDate, "2026-12-21")
  assert.ok(reminder.emailSentAt)
  auth.session = { user: financeActor }
  assert.equal((await transition(record.id, "new", "required_documents")).status, 200)
  auth.session = { user: requesterActor }
  assert.equal((await comment("The document is attached.", "signed-invoice.txt", submission)).status, 200)
  assert.equal(requestStore.get(record.id).status, "required_documents")
  auth.session = { user: financeActor }
  assert.equal((await transition(record.id, "required_documents", "in_progress")).status, 200)
  assert.equal(requestStore.get(record.id).status, "in_progress")
})
