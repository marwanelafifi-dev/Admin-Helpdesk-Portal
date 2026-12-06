import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { roleToFunctionId } from "@/lib/functionRegistry"
import { markOverdueContractRenewals, recordRenewalDecision, refreshRenewalCycles, runContractRenewalNotifications, syncContractRenewalEmployees } from "@/lib/contractRenewalService"
import { readRenewalStore } from "@/lib/contractRenewalStore"
import { renewalConfig } from "@/lib/contractRenewals"

export const runtime = "nodejs"
function canManage(session: { user?: { role?: string | null } } | null) { return Boolean(session?.user && (session.user.role === "Full Access" || roleToFunctionId(session.user.role) === "hr")) }
export async function GET() {
  const session = await auth(); if (!canManage(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const store = readRenewalStore(); const employees = store.employees.filter((employee) => employee.renewalRequired)
  return NextResponse.json({ employees, cycles: store.cycles.filter((cycle) => employees.some((employee) => employee.email === cycle.employeeEmail)), notifications: store.notifications, sync: store.sync, config: { ...renewalConfig(), redirectTo: renewalConfig().redirectTo ? "configured" : undefined } })
}
export async function POST(request: Request) {
  const session = await auth(); if (!canManage(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const body = await request.json().catch(() => ({})); const action = body.action
  try {
    if (action === "sync") return NextResponse.json(await syncContractRenewalEmployees())
    if (action === "run") return NextResponse.json({ created: refreshRenewalCycles(), notices: await runContractRenewalNotifications(), overdue: markOverdueContractRenewals() })
    if (action === "decision" && (body.decision === "renew" || body.decision === "not_renew")) return NextResponse.json({ cycle: recordRenewalDecision(String(body.cycleId), body.decision, session?.user?.name ?? session?.user?.email ?? "People Team", typeof body.comment === "string" ? body.comment : undefined) })
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 })
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Contract renewal action failed" }, { status: 500 }) }
}
