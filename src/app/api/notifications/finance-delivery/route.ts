import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { canAccessPath } from "@/lib/access"
import { financeEmailPolicySchema, readFinanceEmailPolicy, writeFinanceEmailPolicy } from "@/lib/emailConfig"
import { logServerAudit } from "@/lib/serverAuditLog"

export const runtime = "nodejs"

export async function GET() {
  const user = (await auth())?.user
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canAccessPath("/admin/notifications", user.permissions, user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  return NextResponse.json({ policy: readFinanceEmailPolicy() })
}

export async function PUT(request: Request) {
  const user = (await auth())?.user
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canAccessPath("/admin/notifications", user.permissions, user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const result = financeEmailPolicySchema.safeParse(await request.json().catch(() => null))
  if (!result.success) return NextResponse.json({ error: "Set both recipient options for every Finance email event." }, { status: 400 })
  try {
    writeFinanceEmailPolicy(result.data)
  } catch {
    return NextResponse.json({ error: "Could not save Finance email delivery settings." }, { status: 500 })
  }
  logServerAudit({
    actor: user.name || user.email || "Administrator", actorEmail: user.email || "",
    action: "system_event", targetId: "finance-email-delivery", targetTitle: "Finance email delivery settings",
    details: JSON.stringify(result.data), category: "email", outcome: "success", functionName: "Finance",
  })
  return NextResponse.json({ policy: result.data })
}
