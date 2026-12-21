/**
 * Single source of truth for which support function ("portal") owns each
 * request module, and which other functions are allowed to see it.
 *
 * Why this exists: every function's aggregate views (Dashboard, All
 * Requests, Feedback & Reports) must show only that function's own data —
 * confidentiality between departments depends on it. Rather than each
 * function's page maintaining its own "exclude these other modules" list
 * (easy to forget to update), every module is registered here ONCE with
 * its owner, and visibility is derived from that registration.
 *
 * Fail-closed by design: a module id that isn't registered here is
 * invisible to every function (see `isModuleVisibleToFunction`) — so a
 * newly-added module can never accidentally leak into another function's
 * view just because someone forgot to add an exclusion somewhere.
 *
 * Adding a new module for an existing or new function:
 *   1. Add one entry below with its `owner` (and `sharedWith` only if
 *      another function genuinely needs to see it too — e.g. because that
 *      other function is where requests get submitted from).
 *   2. That's it. Every function's aggregate view calls
 *      `modulesVisibleToFunction(<that function>)` and picks the change up
 *      automatically — no other file needs to change.
 */

export type FunctionId = "admin" | "hr" | "finance"

export const FUNCTION_IDS: FunctionId[] = ["admin", "hr", "finance"]

export interface ModuleOwnership {
  /** The function whose staff actually process this module's requests. */
  owner: FunctionId
  /**
   * Other functions that legitimately also need visibility — typically
   * because that function's portal is where the request gets submitted
   * from, even though a different function's staff handle it.
   */
  sharedWith?: FunctionId[]
}

export const MODULE_REGISTRY: Record<string, ModuleOwnership> = {
  // Administration Team's own service modules
  shipping: { owner: "admin" },
  maintenance: { owner: "admin" },
  purchase: { owner: "admin" },
  event: { owner: "admin" },
  travel: { owner: "admin" },
  general: { owner: "admin" },

  // Onboarding/offboarding is an Administration workflow. People Team handles
  // the distinct hr_* services below. Keep Administration HR records out of
  // People dashboards, queues, feedback, notifications, and task views.
  hr: { owner: "admin" },
  hr_general: { owner: "hr" },
  hr_letter: { owner: "hr" },
  hr_travel_letter: { owner: "hr" },

  // Finance Team's own service modules.
  finance_reimbursement: { owner: "finance" },
  finance_travel_reimbursement: { owner: "finance" },
  finance_invoice_payment: { owner: "finance" },
}

/**
 * Modules where submitting past "New" triggers a manager-approval email
 * (signed one-click Approve/Reject links). Single source of truth for the
 * three call sites that previously hardcoded this list separately:
 * `engineService.ts`'s awaiting-approval trigger, `send-approval-email`'s
 * module gate/dispatch, and the request-detail page's approval banner.
 */
export const MANAGER_APPROVAL_MODULES = [
  "purchase",
  "shipping",
  "travel",
  "finance_reimbursement",
  "finance_travel_reimbursement",
  "finance_invoice_payment",
] as const

/**
 * Whether this specific request needs manager approval. Most approval
 * modules always do. PO-backed Finance requests bypass manager approval
 * unless a Pre Paid Invoice has a selected approver.
 */
export function requiresManagerApproval(request: { module: string; payload?: unknown }): boolean {
  if (!(MANAGER_APPROVAL_MODULES as readonly string[]).includes(request.module)) return false

  const payload = (request.payload ?? {}) as Record<string, unknown>
  if (request.module === "finance_invoice_payment") {
    if (payload.poOrContract === "contract" || payload.poOrContract === "other") return true
    return payload.poOrContract === "po" &&
      typeof payload.approverEmail === "string" &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.approverEmail.trim())
  }
  if (request.module === "finance_reimbursement") return payload.poOption === "no_po"

  return true
}

export function requestApproverLabel(request: { module: string; payload?: unknown }) {
  if (request.module === "travel" || request.module === "finance_travel_reimbursement") return "Authorized Manager"
  if (request.module === "finance_invoice_payment" && (request.payload as { poOrContract?: string })?.poOrContract === "po") return "Selected Approver"
  return "Direct Manager"
}

/** True if `fn` is allowed to see requests from `moduleId`. Unregistered module ids are hidden from everyone by default. */
export function isModuleVisibleToFunction(moduleId: string, fn: FunctionId): boolean {
  const entry = MODULE_REGISTRY[moduleId]
  if (!entry) return false
  return entry.owner === fn || (entry.sharedWith?.includes(fn) ?? false)
}

/** Every function portal where notifications for this module belong. */
export function functionsVisibleToModule(moduleId: string): FunctionId[] {
  return FUNCTION_IDS.filter((fn) => isModuleVisibleToFunction(moduleId, fn))
}

/**
 * Best-effort scope migration for notifications created before function
 * metadata was stored. Unknown legacy notifications default to Admin so they
 * can never leak into HR or Finance.
 */
export function functionsForLegacyRequestId(requestId?: string): FunctionId[] {
  const prefix = (requestId ?? "").split("-")[0]?.toUpperCase()
  if (["HRG", "HRL", "HRLTR"].includes(prefix)) return ["hr"]
  if (["REI", "TRE", "INV"].includes(prefix)) return ["finance"]
  if (prefix === "HR") return ["admin"]
  return ["admin"]
}

/**
 * The function that owns (executes) work for a module — drives which
 * function's email account sends notifications for that module. Falls back
 * to "admin" for unregistered module ids.
 */
export function functionForModule(moduleId: string): FunctionId {
  return MODULE_REGISTRY[moduleId]?.owner ?? "admin"
}

/**
 * The function-owned request-detail route. Notifications must use this rather
 * than the legacy shared `/requests/[id]` route so opening a Finance or
 * People request retains the correct portal navigation and access context.
 */
export function requestDetailPathForModule(moduleId: string, requestId: string): string {
  const requestIdPath = encodeURIComponent(requestId)
  switch (functionForModule(moduleId)) {
    case "finance":
      return `/departments/finance/requests/${requestIdPath}`
    case "hr":
      return `/departments/hr/requests/${requestIdPath}`
    default:
      return `/requests/${requestIdPath}`
  }
}

/** Human-facing service names. Internal module identifiers must not leak into portal UI or email. */
const MODULE_LABELS: Record<string, string> = {
  shipping: "Shipping",
  maintenance: "Maintenance",
  purchase: "Purchase",
  event: "Event",
  travel: "Travel",
  general: "General Request",
  hr: "Onboarding / Offboarding",
  hr_general: "People General Request",
  hr_letter: "HR Letter Request",
  hr_travel_letter: "HR Travel Letter Request",
  finance_reimbursement: "General Reimbursement",
  finance_travel_reimbursement: "Travel Reimbursement",
  finance_invoice_payment: "Pre Paid Invoice",
}

export function requestModuleLabel(moduleId: string): string {
  return MODULE_LABELS[moduleId] ?? moduleId
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

/** Every module id visible to `fn` — pass this as the `moduleScope` for that function's Dashboard / All Requests / Feedback & Reports. */
export function modulesVisibleToFunction(fn: FunctionId): string[] {
  return Object.keys(MODULE_REGISTRY).filter((moduleId) => isModuleVisibleToFunction(moduleId, fn))
}

/**
 * The real-world team/role name whose members actually process a function's
 * requests — used to resolve notification and CC audiences (e.g. "who is
 * 'Administration Team' for module X?").
 */
export const FUNCTION_TEAM_ROLE: Record<FunctionId, string> = {
  admin: "Administration Team",
  hr: "People Team",
  finance: "Finance Team",
}

/** The team role that owns (executes) work for a given module id. Falls back to Administration Team for unregistered ids. */
export function ownerTeamRoleForModule(moduleId: string): string {
  const entry = MODULE_REGISTRY[moduleId]
  return FUNCTION_TEAM_ROLE[entry?.owner ?? "admin"]
}

/** Every team role name allowed to see a module (owner + sharedWith), for notification/CC fan-out. */
export function teamRolesForModule(moduleId: string): string[] {
  const entry = MODULE_REGISTRY[moduleId]
  if (!entry) return []
  const roles = new Set<string>([FUNCTION_TEAM_ROLE[entry.owner]])
  entry.sharedWith?.forEach((fn) => roles.add(FUNCTION_TEAM_ROLE[fn]))
  return Array.from(roles)
}

/** Maps a real role name back to the FunctionId whose team it belongs to, or null if it isn't a function "team" role (e.g. Full Access, Requester, Manager). */
export function roleToFunctionId(role?: string | null): FunctionId | null {
  const normalized = role?.trim().toLowerCase()
  if (!normalized) return null

  // Team-role variants created in the Roles editor (for example,
  // "People Team - Payroll" or the legacy "People Team -----") retain
  // their function identity. Their individual permissions still decide
  // which requests they may read.
  const matches = (baseRole: string) => normalized.startsWith(baseRole.toLowerCase())

  if (matches("Administration Team")) return "admin"
  if (matches("People Team")) return "hr"
  if (matches("Finance Team")) return "finance"
  return null
}

/**
 * Administration SLA reminders are internal operational work.  Keep this
 * separate from generic Administration-path permissions: only Full Access
 * and members of the Administration Team (including a configured team-role
 * variant) may receive or view them.
 */
export function isAdministrationTeamMember(role?: string | null): boolean {
  return roleToFunctionId(role) === "admin"
}

export function canAccessAdministrationSlaReminders(role?: string | null, permissions: string[] = []): boolean {
  return role === "Full Access"
    || (isAdministrationTeamMember(role) && (permissions.includes("*") || permissions.includes("page:admin-sla-reminders")))
}

/** A Travel-created HR letter is handled in the same People queue as a standard HR letter. */
function hasReadAllModuleAccess(readAllModules: string[], moduleId: string): boolean {
  return readAllModules.includes(moduleId)
    || (moduleId === "hr_travel_letter" && readAllModules.includes("hr_letter"))
}

/**
 * Whether `role`'s own function owns/shares every module in `moduleIds` —
 * used by a function-exclusive module's list/aggregate page to decide "show
 * every request" vs "show only my own". This is deliberately separate from
 * the legacy `readModules`/`readAllModules` per-role opt-in arrays in
 * `access.ts`, which were built for *cross-function* grants (e.g. a Finance
 * user also reading Travel/Maintenance) and were never populated for a
 * function's own team role on its own exclusive modules — relying on that
 * mechanism here would show an empty list to e.g. every real "Finance Team"
 * user, including on their own submissions.
 */
export function canViewAllInOwnFunctionModules(
  moduleIds: string[],
  role?: string | null,
  permissions: string[] = [],
  readAllModules: string[] = [],
): boolean {
  if (role === "Full Access" || permissions.includes("*")) return true
  // Owning a function only identifies which modules this role may work with.
  // The Read capability is the explicit switch for seeing every request;
  // without it, the page must remain scoped to the requester's own records.
  if (!permissions.includes("read")) return false
  // An explicit per-module "View ALL Requests From" grant in Roles may
  // extend a team member into another function. This is intentionally more
  // specific than the team-role default and must take precedence here.
  if (moduleIds.every((moduleId) => hasReadAllModuleAccess(readAllModules, moduleId))) return true
  const fn = roleToFunctionId(role)
  return !!fn && moduleIds.every((m) => isModuleVisibleToFunction(m, fn))
}

/** Read Own is the explicit permission for a requester's personal records. */
export function canViewOwnRequests(permissions: string[] = []): boolean {
  return permissions.includes("*") || permissions.includes("read") || permissions.includes("read_own")
}

/**
 * Whether a signed-in viewer may see a specific request, used to close the
 * gap where a module is function-exclusive (owner isn't "admin" and isn't
 * shared with "admin") — e.g. hr_general, hr_letter, finance_reimbursement.
 * Full Access always sees everything. Otherwise a viewer may see a request
 * only when their team owns/shares the module, or they are the requester or
 * a CC recipient. This is intentionally enforced for Administration-owned
 * modules too: being signed in must never grant access to another function's
 * confidential request data.
 */
export function isRequestVisibleToViewer(params: {
  moduleId: string
  role?: string | null
  permissions?: string[]
  readAllModules?: string[]
  viewerEmail?: string | null
  requesterEmail?: string | null
  ccEmails?: string[]
}): boolean {
  if (params.role === "Full Access" || params.permissions?.includes("*")) return true
  const fn = roleToFunctionId(params.role)
  if (params.permissions?.includes("read") && (
    (fn && isModuleVisibleToFunction(params.moduleId, fn))
    || hasReadAllModuleAccess(params.readAllModules ?? [], params.moduleId)
  )) return true
  if (!params.permissions?.includes("read_own")) return false
  const viewer = (params.viewerEmail ?? "").trim().toLowerCase()
  if (!viewer) return false
  if ((params.requesterEmail ?? "").trim().toLowerCase() === viewer) return true
  return (params.ccEmails ?? []).some((e) => (e ?? "").trim().toLowerCase() === viewer)
}
