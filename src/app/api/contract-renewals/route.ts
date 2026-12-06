import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { roleToFunctionId } from "@/lib/functionRegistry"
import { markOverdueContractRenewals, recordRenewalDecision, refreshRenewalCycles, runContractRenewalNotifications, syncContractRenewalEmployees } from "@/lib/contractRenewalService"
import { readRenewalStore, setRenewalPaused } from "@/lib/contractRenewalStore"
import { renewalConfig } from "@/lib/contractRenewals"
import { canReceiveRenewalTest } from "@/lib/contractRenewalTest"
import { sendRenewalDeliveryTest } from "@/lib/emailService"
import { serverNotificationStore } from "@/lib/serverNotificationStore"

export const runtime = "nodejs"
function canManage(session: { user?: { role?: string | null } } | null) { return Boolean(session?.user && (session.user.role === "Full Access" || roleToFunctionId(session.user.role) === "hr")) }
export async function GET() {
  const session = await auth(); if (!canManage(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const store = readRenewalStore()
  const employees = store.employees.filter(employee => employee.renewalRequired).map(employee => ({
    ...employee, remindersPaused: store.pausedEmployees.includes(employee.email),
  }))
  return NextResponse.json({ employees, cycles: store.cycles.filter((cycle) => employees.some((employee) => employee.email === cycle.employeeEmail)), notifications: store.notifications, sync: store.sync, config: { ...renewalConfig(), redirectTo: renewalConfig().redirectTo ? "configured" : undefined } })
}
export async function POST(request: Request) {
  const session = await auth(); if (!canManage(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const body = await request.json().catch(() => ({})); const action = body.action
  try {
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
      const [bell, email] = await Promise.allSettled([
        Promise.resolve().then(() => serverNotificationStore.add({
          id: `renewal-test-${crypto.randomUUID()}`,
          userId: session.user.id,
          type: "contract_renewal_test",
          title: "Contract renewal delivery test",
          description: "This is your sample People Team notification. No action is required.",
          actionUrl: "/departments/hr/contract-renewals",
          functionIds: ["hr"],
          createdAt: new Date().toISOString(),
          read: false,
        })),
        sendRenewalDeliveryTest(),
      ])
      return NextResponse.json({
        bellCreated: bell.status === "fulfilled",
        emailAccepted: email.status === "fulfilled",
      })
    }
    if (action === "sync") return NextResponse.json(await syncContractRenewalEmployees())
    if (action === "run") return NextResponse.json({ created: refreshRenewalCycles(), notices: await runContractRenewalNotifications(), overdue: markOverdueContractRenewals() })
    if (action === "decision" && (body.decision === "renew" || body.decision === "not_renew")) return NextResponse.json({ cycle: recordRenewalDecision(String(body.cycleId), body.decision, session?.user?.name ?? session?.user?.email ?? "People Team", typeof body.comment === "string" ? body.comment : undefined) })
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 })
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Contract renewal action failed" }, { status: 500 }) }
}
