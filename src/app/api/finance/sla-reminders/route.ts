import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { readFinanceSlaReminders } from "@/lib/financeSlaReminderStore"
import { roleToFunctionId } from "@/lib/functionRegistry"
import { requestStore } from "@/lib/requestStore"
import { REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"

export const runtime = "nodejs"

const SLA_INACTIVE = new Set(["completed", "cancelled", "delivered", "rejected", REQUIRED_DOCUMENTS_STATUS])

export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (session.user.role !== "Full Access" && roleToFunctionId(session.user.role) !== "finance") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const requests = new Map(requestStore.getAll().map((request) => [request.id, request]))
  const reminders = readFinanceSlaReminders()
    .filter((reminder) => !SLA_INACTIVE.has(String(requests.get(reminder.requestId)?.status ?? "")))
    .sort((a, b) => a.deadlineDate.localeCompare(b.deadlineDate))

  return NextResponse.json({ data: reminders, count: reminders.length })
}
