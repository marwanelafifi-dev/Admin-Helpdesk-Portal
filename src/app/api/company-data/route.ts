import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { isSuperAdmin, hasPermission } from "@/lib/access"
import { readCompanyData, writeCompanyData, type CompanyDataShape } from "@/lib/companyDataServerStore"
import { logServerAudit } from "@/lib/serverAuditLog"
import { companyFromEmail, COMPANY_IDS, COMPANY_LABELS, type CompanyId } from "@/lib/company"

export const runtime = "nodejs"

function canEditCompany(user: { role?: string; permissions?: string[] }, company: CompanyId) {
  const permission = company === "buchi" ? "page:admin-company-data-buchi" : "page:admin-company-data"
  return isSuperAdmin(user.role) || hasPermission(user.permissions, permission)
}

function requestedCompany(req: Request, email?: string | null) {
  const value = new URL(req.url).searchParams.get("company")
  if (value === null) return companyFromEmail(email)
  return COMPANY_IDS.find(company => company === value.trim().toLowerCase())
}

/**
 * GET /api/company-data
 * Returns the shared company data lookup tables. Any signed-in user can
 * read — every module form uses these dropdowns.
 */
export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const company = requestedCompany(req, session.user.email)
  if (!company) return NextResponse.json({ error: "Unknown company" }, { status: 400 })
  if (company !== companyFromEmail(session.user.email) && !canEditCompany(session.user, company)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  return NextResponse.json({ data: readCompanyData(company), company })
}

export async function PUT(req: Request) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const company = requestedCompany(req, session.user.email)
  if (!company) return NextResponse.json({ error: "Unknown company" }, { status: 400 })
  if (!canEditCompany(session.user, company)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid company data" }, { status: 400 })
  }
  const before = readCompanyData(company)

  // Diff each list and log one audit entry per changed section
  const LABELS: Record<keyof CompanyDataShape, string> = {
    suppliers:           "Suppliers",
    cost_centers:        "Cost Centers",
    managers:            "Managers",
    authorized_managers: "Authorized Managers",
    travel_expense_descriptions: "Travel Expense Descriptions",
    carriers:            "Carriers",
    departments:         "Departments",
    sectors:             "Sectors",
  }
  const actor = session?.user?.name ?? session?.user?.email ?? "Admin"
  const actorEmail = session?.user?.email ?? ""
  const keys = Object.keys(LABELS) as (keyof CompanyDataShape)[]
  const next = { ...before }
  for (const key of keys) {
    const values = body[key]
    if (values === undefined) continue
    const managerList = key === "managers" || key === "authorized_managers"
    if (!Array.isArray(values) || !values.every(value => typeof value === "string" ||
      (managerList && value && typeof value.name === "string" && typeof value.email === "string"))) {
      return NextResponse.json({ error: `Invalid ${LABELS[key]} data` }, { status: 400 })
    }
    next[key] = values
  }
  writeCompanyData(next, company)

  for (const key of keys) {
    const beforeList = (before[key] as string[]).map((v) => typeof v === "string" ? v : (v as any).name ?? "")
    const afterList  = (next[key]   as string[]).map((v) => typeof v === "string" ? v : (v as any).name ?? "")
    const added   = afterList.filter((v) => !beforeList.includes(v))
    const removed = beforeList.filter((v) => !afterList.includes(v))
    if (added.length === 0 && removed.length === 0) continue

    const changes: string[] = []
    if (added.length > 0)   changes.push(`Added: ${added.join(", ")}`)
    if (removed.length > 0) changes.push(`Removed: ${removed.join(", ")}`)

    logServerAudit({
      actor,
      actorEmail,
      action: "company_data_updated",
      targetId: key,
      targetTitle: `${LABELS[key]} — ${COMPANY_LABELS[company]}`,
      details: `Company: ${COMPANY_LABELS[company]} | ${changes.join(" | ")}`,
      category: "user", // reuse "user" category so it shows under the User filter
    })
  }

  return NextResponse.json({ data: next, company })
}
