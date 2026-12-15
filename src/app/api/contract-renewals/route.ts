import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { canAccessContractRenewals, canManageContractRenewals } from "@/lib/access"
import { retryRenewalDelivery, runRenewalHrFollowups, notifyRenewalOutcome, saveLastRenewalDate, markOverdueContractRenewals, refreshRenewalCycles, runContractRenewalNotifications, syncContractRenewalEmployees } from "@/lib/contractRenewalService"
import { addManualEmployee, deleteManualRenewal, clearTestEmailLogs, closeRejectedRenewal, completeRenewalTest, readRenewalStore, recordRenewalDecision, saveNotification, setRenewalPaused, startRenewalTest, visibleRenewalHistory } from "@/lib/contractRenewalStore"
import { addDays, renewalConfig, resolveRenewalManager } from "@/lib/contractRenewals"
import { canReceiveRenewalTest } from "@/lib/contractRenewalTest"
import { sendRenewalDeliveryTest } from "@/lib/emailService"
import { serverNotificationStore } from "@/lib/serverNotificationStore"

export const runtime = "nodejs"
export async function GET() {
  const session = await auth()
  if (!session?.user || !canAccessContractRenewals(session.user.role, session.user.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  let store: ReturnType<typeof readRenewalStore>
  try {
    store = readRenewalStore()
  } catch (error) {
    console.error("[contract-renewals] Could not read renewal data", error)
    return NextResponse.json({ error: "Contract renewal data is unavailable. Contact Platform Administration." }, { status: 503 })
  }
  const employees = store.employees.filter(employee => employee.renewalRequired).map(({ aliases: _aliases, ...employee }) => ({
    ...employee, managerEmail: resolveRenewalManager(employee.managerEmail, store.employees),
    remindersPaused: store.pausedEmployees.includes(employee.email),
  }))
  const canManage = canManageContractRenewals(session.user.role, session.user.permissions)
  const canTest = canManage && canReceiveRenewalTest(session.user.email)
  const history = visibleRenewalHistory(store, canTest)
  return NextResponse.json({
    employees: [...employees, ...store.manualEmployees.map(({ employee }) => ({ ...employee, manual: true, remindersPaused: false }))],
    cycles: [...store.cycles.filter(c => employees.some(e => e.email === c.employeeEmail)), ...store.manualEmployees.map(row => row.cycle)],
    ...history,
    notifications: history.notifications.map(notice => ({
      ...notice, managerEmail: notice.stage.startsWith("notice_") && (notice.managerEmail || notice.status === "sent")
        ? resolveRenewalManager(notice.managerEmail || notice.to, store.employees) : undefined,
    })),
    canManage, canTest,
    sync: store.sync, config: { dryRun: renewalConfig().dryRun, writeback: renewalConfig().writeback },
  })
}
const testing = new Set<string>()
export async function POST(request: Request) {
  const session = await auth()
  if (!session?.user || !canManageContractRenewals(session.user.role, session.user.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  const body = await request.json().catch(() => ({})); const action = body.action
  const actor = session?.user?.email || session?.user?.id || "People Team"
  try {
    if (action === "clear_test_email_logs") {
      return NextResponse.json({ deleted: clearTestEmailLogs(canReceiveRenewalTest(session?.user?.email)) })
    }
    if (action === "add_manual_employee" || action === "delete_manual_employee" || action === "delete_manual_decision") {
      try {
        if (action === "add_manual_employee") return NextResponse.json({ cycle: addManualEmployee(body.employee, actor) }, { status: 201 })
        if (testing.has(body.cycleId)) return NextResponse.json({ error: "A test is sending. Try again when delivery finishes." }, { status: 409 })
        deleteManualRenewal(body.cycleId, actor, action === "delete_manual_decision" ? String(body.decisionId ?? "") : undefined)
        return NextResponse.json({ ok: true })
      } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the manual employee." }, { status: 400 })
      }
    }
    if (action === "set_reminders_paused") {
      if (typeof body.email !== "string" || typeof body.paused !== "boolean") {
        return NextResponse.json({ error: "Choose an employee and a delivery setting." }, { status: 400 })
      }
      const saved = setRenewalPaused(body.email.trim().toLowerCase(), body.paused, session?.user?.email || session?.user?.id || "People Team")
      return saved ? NextResponse.json({ paused: body.paused }) : NextResponse.json({ error: "Employee not found in the renewal queue." }, { status: 404 })
    }
    if (action === "test_delivery") {
      if (!session?.user?.id || !canReceiveRenewalTest(session.user.email)) {
        return NextResponse.json({ error: "Sign in as the test recipient." }, { status: 403 })
      }
      if (testing.has(body.cycleId)) return NextResponse.json({ error: "A test is already sending." }, { status: 409 })
      const selected = startRenewalTest(body.cycleId)
      if (!selected) return NextResponse.json({ error: "Choose a manual employee awaiting a test decision." }, { status: 400 })
      testing.add(body.cycleId)
      try {
        const { cycle: dates, employee, test: { id: previewId } } = selected
        const results = []
        for (const [index, date] of [dates.notice1, dates.notice2, dates.notice3].entries()) {
          const number = index + 1
          const [bell, email] = await Promise.allSettled([
            Promise.resolve().then(() => serverNotificationStore.add({
              id: `renewal-test-${crypto.randomUUID()}`,
              userId: session.user.id,
              type: "contract_renewal_test",
              title: `[TEST] Contract renewal · Notice ${number} of 3`,
              description: `${employee.fullName} · Planned reminder for ${date}. Check your email to try the decision buttons.`,
              actionUrl: "/departments/hr/contract-renewals",
              functionIds: ["hr"],
              createdAt: new Date().toISOString(),
              read: false,
            })),
            sendRenewalDeliveryTest(previewId, number, date, dates.contractEnd, addDays(dates.notice3, 3), employee, session.user.name),
          ])
          saveNotification({ id: crypto.randomUUID(), cycleId: previewId, stage: (["notice_1", "notice_2", "notice_3"] as const)[index],
            channel: "email", to: session.user.email!, cc: [], sentAt: new Date().toISOString(), status: email.status === "fulfilled" ? "sent" : "failed" })
          results.push({ number, bellCreated: bell.status === "fulfilled", emailAccepted: email.status === "fulfilled" })
        }
        return NextResponse.json({ results, bellCreated: results.every(r => r.bellCreated), emailAccepted: results.every(r => r.emailAccepted) })
      } finally { testing.delete(body.cycleId) }
    }
    if (action === "sync") return NextResponse.json(await syncContractRenewalEmployees())
    if (action === "run") {
      const created = refreshRenewalCycles()
      const notices = await runContractRenewalNotifications()
      await runRenewalHrFollowups()
      return NextResponse.json({ created, notices, overdue: markOverdueContractRenewals() })
    }
    if (action === "retry_delivery") return NextResponse.json({ notification: await retryRenewalDelivery(String(body.notificationId)) })
    if (action === "close_rejected" || action === "close_test_rejected") {
      const personal = action === "close_test_rejected"
      if (personal && !canReceiveRenewalTest(session?.user?.email)) return NextResponse.json({ error: "Sign in as the test recipient." }, { status: 403 })
      return NextResponse.json({ closure: closeRejectedRenewal(String(body.cycleId), String(body.finalAction || ""), String(body.date || ""), actor, personal) })
    }
    if (action === "complete_test_renewal") {
      if (!canReceiveRenewalTest(session?.user?.email)) return NextResponse.json({ error: "Sign in as the test recipient." }, { status: 403 })
      return NextResponse.json({ test: completeRenewalTest(String(body.cycleId), String(body.date), actor) })
    }
    if (action === "set_last_renewal_date") {
      const cycle = await saveLastRenewalDate(String(body.cycleId), String(body.date), actor)
      return NextResponse.json({ cycle })
    }
    if (action === "decision" || action === "retry_outcome") {
      const store = readRenewalStore()
      let cycle = store.cycles.find(c => c.id === body.cycleId)
      if (!cycle) return NextResponse.json({ error: "Renewal cycle not found." }, { status: 404 })
      if (action === "decision") {
        const comment = typeof body.comment === "string" ? body.comment.trim() : ""
        if (!["renew", "not_renew"].includes(body.decision) || (body.decision === "not_renew" && !comment) || comment.length > 2000) {
          return NextResponse.json({ error: "Choose a decision and include a reason for rejection." }, { status: 400 })
        }
        const decided = recordRenewalDecision(cycle.id, body.decision, actor, comment || undefined)
        if (!decided) return NextResponse.json({ error: "This renewal is no longer awaiting a decision." }, { status: 409 })
        cycle = decided
      }
      if (!cycle.decision) return NextResponse.json({ error: "A manager decision is required." }, { status: 409 })
      const employee = store.employees.find(e => e.email === cycle.employeeEmail)
      const result = await notifyRenewalOutcome(cycle.id, employee?.fullName || cycle.employeeEmail, cycle.decisionBy || actor, cycle.decision === "renew", cycle.decisionComment, action === "retry_outcome")
      return NextResponse.json({ cycle, result })
    }
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 })
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Contract renewal action failed" }, { status: 500 }) }
}
