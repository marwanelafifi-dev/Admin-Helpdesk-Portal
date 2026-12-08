import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { canAccessPath } from "@/lib/access"
import { readEmailConfig, validateEmailConfig, writeEmailConfig, type EmailFunctionId } from "@/lib/emailConfig"

export const runtime = "nodejs"

const VALID_FUNCTIONS: EmailFunctionId[] = ["admin", "hr", "finance"]

function parseFunctionId(value: string | null): EmailFunctionId {
  return VALID_FUNCTIONS.includes(value as EmailFunctionId) ? (value as EmailFunctionId) : "admin"
}

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canAccessPath("/admin/notifications", session.user.permissions, session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const functionId = parseFunctionId(req.nextUrl.searchParams.get("functionId"))
  const config = readEmailConfig(functionId)
  return NextResponse.json({ config })
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  if (!canAccessPath("/admin/notifications", session.user.permissions, session.user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const { config, functionId: rawFunctionId } = await req.json()
  if (!config?.method || !config?.values) {
    return NextResponse.json({ error: "Invalid config" }, { status: 400 })
  }
  const functionId = parseFunctionId(rawFunctionId ?? null)
  const validationError = validateEmailConfig(functionId, config)
  if (validationError) {
    return NextResponse.json({ error: validationError }, { status: 400 })
  }
  writeEmailConfig(functionId, config)
  return NextResponse.json({ ok: true })
}
