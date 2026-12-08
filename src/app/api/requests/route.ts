import { NextResponse } from "next/server"
import { canAccessRequest } from "@/lib/requestAccess"
import { notifySavedRequest } from "@/lib/requestEventEmail"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { deletedRequestStore } from "@/lib/deletedRequestStore"
import { requestTombstoneStore } from "@/lib/requestTombstoneStore"
import { getDefaultAssignee, readUsers } from "@/lib/userStore"
import type { EngineRequest } from "@/services/engineService"
import { getCompanyFromEmail, getRequestCompany } from "@/lib/userCompany"
import { scopeRequestsByModuleAccess, type UserWithModuleAccess } from "@/lib/access"
import { functionForModule, isRequestVisibleToViewer, requiresManagerApproval, MODULE_REGISTRY, roleToFunctionId } from "@/lib/functionRegistry"
import { logServerAudit } from "@/lib/serverAuditLog"
import { hasRecordedApproval } from "@/lib/approvalRules"
import { deliverFeedbackSurveyForRequest } from "@/lib/feedbackSurveyDelivery"

export const runtime = "nodejs"

// Keep imports in sync with every function's registered request modules.
const REQUEST_MODULES = new Set(Object.keys(MODULE_REGISTRY))
const REQUEST_STATUSES = new Set(["draft", "new", "in_progress", "on_hold", "in_customs", "in_transit", "awaiting_approval", "delivered", "completed", "cancelled"])

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
}

function withCompanyClassification(request: EngineRequest): EngineRequest {
  const company = getRequestCompany(request.module, request.requesterEmail)
  return {
    ...request,
    companyId: company?.id,
    companyName: company?.name,
  }
}

function normalizeImportedRequest(value: unknown, moduleId: string): EngineRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Each imported request must be a JSON object")
  }

  const request = value as Partial<EngineRequest>
  if (!isNonEmptyString(request.id)) throw new Error("An imported request is missing its ID")
  if (request.module !== moduleId) {
    throw new Error(`Request ${request.id} does not belong to module ${moduleId}`)
  }
  if (!isNonEmptyString(request.title)) throw new Error(`Request ${request.id} is missing its title`)
  if (!isNonEmptyString(request.status)) throw new Error(`Request ${request.id} is missing its status`)
  if (!isNonEmptyString(request.requesterId)) throw new Error(`Request ${request.id} is missing requesterId`)
  if (!isNonEmptyString(request.requesterName)) throw new Error(`Request ${request.id} is missing requesterName`)
  if (!isNonEmptyString(request.requesterEmail)) throw new Error(`Request ${request.id} is missing requesterEmail`)
  if (!request.payload || typeof request.payload !== "object" || Array.isArray(request.payload)) {
    throw new Error(`Request ${request.id} has an invalid payload`)
  }
  if (!Array.isArray(request.statusHistory)) {
    throw new Error(`Request ${request.id} has an invalid status history`)
  }
  if (!isNonEmptyString(request.createdAt) || Number.isNaN(Date.parse(request.createdAt))) {
    throw new Error(`Request ${request.id} has an invalid createdAt date`)
  }
  if (!isNonEmptyString(request.updatedAt) || Number.isNaN(Date.parse(request.updatedAt))) {
    throw new Error(`Request ${request.id} has an invalid updatedAt date`)
  }

  const company = getRequestCompany(moduleId, request.requesterEmail)
  return {
    ...request,
    id: request.id.trim(),
    module: moduleId,
    title: request.title.trim(),
    status: request.status,
    requesterId: request.requesterId.trim(),
    requesterName: request.requesterName.trim(),
    requesterEmail: request.requesterEmail.trim(),
    ...(company ? { companyId: company.id, companyName: company.name } : {}),
    payload: request.payload,
    statusHistory: request.statusHistory,
    commentHistory: Array.isArray(request.commentHistory) ? request.commentHistory : [],
    adminCc: Array.isArray(request.adminCc) ? request.adminCc : [],
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  } as EngineRequest
}

/**
 * GET /api/requests
 * Returns every request in the shared server store. Used by every list page
 * (My Requests, All Requests, module pages) so users see each others' work.
 * Auth-gated: any signed-in user can read. Client-side filters control what
 * actually renders (e.g. My Requests still filters to current user).
 */
export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const id = new URL(req.url).searchParams.get("id")
  // Classify legacy records at read time as well as new writes. This keeps old
  // requests usable without a destructive data migration.
  const records = id ? [requestStore.get(id)].filter((record): record is EngineRequest => Boolean(record)) : requestStore.getAll()
  const classifiedRequests = records.map(withCompanyClassification)
  const userWithModules: UserWithModuleAccess = {
    id: session.user.id,
    email: session.user.email ?? undefined,
    role: session.user.role,
    readModules: (session.user as any).readModules,
    readAllModules: (session.user as any).readAllModules,
  }
  const isBuchiSession = session.user.role?.toLowerCase().includes("buchi")
    || getCompanyFromEmail(session.user.email)?.id === "buchi"
  const companyScoped = isBuchiSession
    ? scopeRequestsByModuleAccess(classifiedRequests, userWithModules, session.user)
    : classifiedRequests

  // Function-confidentiality scoping: modules exclusive to another function
  // (e.g. hr_general, hr_letter, finance_reimbursement) are hidden from
  // everyone except Full Access, that function's own team, the request's
  // requester, or a CC'd recipient. Admin-visible modules stay open to any
  // signed-in user, matching the existing platform convention.
  const viewerEmail = session.user.email ?? undefined
  const viewerRole = session.user.role
  const isVisible = (r: EngineRequest) =>
    isRequestVisibleToViewer({
      moduleId: r.module,
      role: viewerRole,
      permissions: session.user.permissions ?? [],
      readAllModules: (session.user as any).readAllModules ?? [],
      viewerEmail,
      requesterEmail: r.requesterEmail,
      ccEmails: [
        ...((Array.isArray((r.payload as any)?.ccEmails) ? (r.payload as any).ccEmails : [])),
        ...(Array.isArray(r.adminCc) ? r.adminCc : []),
      ],
    })
  const requests = companyScoped.filter(isVisible)

  if (id) {
    const request = requests.find((item) => item.id === id)
    if (!request) {
      // Return an explicit access result when the record exists but is outside
      // the caller's scope. The client uses this to show a clear restricted
      // screen instead of falling back to browser-cached confidential data.
      const existsButRestricted = companyScoped.some((item) => item.id === id)
      if (existsButRestricted) {
        return NextResponse.json(
          { error: "Access restricted", code: "REQUEST_ACCESS_DENIED" },
          { status: 403 },
        )
      }
      return NextResponse.json({ error: "Request not found" }, { status: 404 })
    }
    return NextResponse.json({ request })
  }

  return NextResponse.json({ data: requests })
}

/**
 * POST /api/requests
 * Creates a new request with a server-issued ID, or upserts an existing
 * request. New clients send operation=create so concurrent submissions can
 * never overwrite each other.
 */
export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await req.json()) as {
    operation?: "create" | "upsert" | "import"
    request?: EngineRequest
    requests?: EngineRequest[]
    audit?: { action: string; details?: string }
    module?: string
  }

  if (body.operation === "import") {
    const perms = (session.user.permissions as string[] | undefined) ?? []
    const role = session.user.role
    const isAdmin = role === "Full Access"
      || perms.includes("*")
      || perms.includes("manage_users")
      || perms.includes("page:admin-database")
    if (!isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const requests = body.requests
    const moduleId = body.module
    if (!moduleId || !REQUEST_MODULES.has(moduleId)) {
      return NextResponse.json({ error: "Invalid import module" }, { status: 400 })
    }
    if (!Array.isArray(requests) || requests.length === 0) {
      return NextResponse.json({ error: "Missing import module or requests" }, { status: 400 })
    }
    if (requests.length > 1000) {
      return NextResponse.json({ error: "A single import is limited to 1,000 requests" }, { status: 400 })
    }

    try {
      const normalized = requests.map((request) => normalizeImportedRequest(request, moduleId))
      const deletedIds = new Set(deletedRequestStore.getAll().map((entry) => entry.request.id))
      const recycled = normalized.find((request) => deletedIds.has(request.id))
      if (recycled) {
        throw new Error(`Request ID ${recycled.id} already exists in the recycle bin`)
      }

      const imported = requestStore.importMany(normalized)
      logServerAudit({
        actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "",
        action: "system_event", targetId: moduleId, targetTitle: "Request import",
        details: `${imported.length} ${moduleId} request(s) imported`, category: "system", outcome: "success",
      })
      return NextResponse.json({ imported: imported.length, requests: imported })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed"
      return NextResponse.json(
        { error: message },
        { status: message.includes("already exists") ? 409 : 400 }
      )
    }
  }

  if (!body?.request || !body.request.id) {
    return NextResponse.json({ error: "Missing request payload" }, { status: 400 })
  }

  const incoming = body.request

  if (!REQUEST_MODULES.has(incoming.module)) {
    return NextResponse.json({ error: "Invalid request module" }, { status: 400 })
  }

  // Auto-assign: if this is a brand-new request (no existing record with the
  // same id) and the incoming payload doesn't already specify an assignee,
  // stamp on the owning function's configured default (if one exists).
  let assignee = {
    assignedToId: incoming.assignedToId ?? null,
    assignedToName: incoming.assignedToName ?? null,
    assignedToEmail: incoming.assignedToEmail ?? null,
  }
  const existing = requestStore.get(incoming.id)
  if ((!existing || incoming.status !== existing.status) && !REQUEST_STATUSES.has(incoming.status)) {
    return NextResponse.json({ error: "Invalid request status" }, { status: 400 })
  }
  if (existing && !canAccessRequest(session.user, existing.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }
  if (existing && existing.module !== incoming.module) {
    return NextResponse.json({ error: "A saved request must stay in its original portal module." }, { status: 409 })
  }
  if (body.operation === "create" && incoming.clientRequestId) {
    const prior = requestStore.getAll().find(r => r.clientRequestId === incoming.clientRequestId)
    if (prior) {
      if (prior.module !== incoming.module || !session.user.email || prior.requesterEmail.toLowerCase() !== session.user.email.toLowerCase()) {
        return NextResponse.json({ error: "Request creation conflict" }, { status: 409 })
      }
      return NextResponse.json({ request: prior })
    }
  }

  if (body.operation === "create" && existing) {
    return NextResponse.json({ error: "A request with this ID already exists." }, { status: 409 })
  }

  // Validate assignments on the server as well as in the selector. This
  // prevents stale clients or direct API calls from routing work to another
  // function's team.
  if (assignee.assignedToId) {
    const selectedAssignee = readUsers().find((user) => user.id === assignee.assignedToId)
    if (!selectedAssignee?.active) {
      return NextResponse.json({ error: "The selected assignee is not active." }, { status: 400 })
    }
    if (roleToFunctionId(selectedAssignee.role) !== functionForModule(incoming.module)) {
      return NextResponse.json(
        { error: "The selected assignee does not belong to the team that owns this request." },
        { status: 400 },
      )
    }
    assignee = {
      assignedToId: selectedAssignee.id,
      assignedToName: selectedAssignee.name,
      assignedToEmail: selectedAssignee.email,
    }
  } else {
    assignee = { assignedToId: null, assignedToName: null, assignedToEmail: null }
  }
  if (body.operation !== "create" && !existing && requestTombstoneStore.has(incoming.id)) {
    return NextResponse.json({ error: "This request was permanently deleted.", code: "REQUEST_DELETED" }, { status: 410 })
  }
  if (incoming.module === "finance_invoice_payment") {
    const payload = (incoming.payload ?? {}) as Record<string, unknown>
    const previousPayload = (existing?.payload ?? {}) as Record<string, unknown>
    const approverEmail = String(payload.approverEmail ?? "").trim().toLowerCase()
    const previousApproverEmail = String(previousPayload.approverEmail ?? "").trim().toLowerCase()
    const approverName = String(payload.approverName ?? "").trim()
    const previousApproverName = String(previousPayload.approverName ?? "").trim()
    const approverChanged = approverEmail !== previousApproverEmail || approverName !== previousApproverName
    const canSelectPoApprover = session.user.role === "Full Access" || roleToFunctionId(session.user.role) === "finance"

    if (approverEmail && payload.poOrContract !== "po") {
      return NextResponse.json({ error: "An invoice approver can only be selected for a PO-backed invoice." }, { status: 400 })
    }
    if (approverEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(approverEmail)) {
      return NextResponse.json({ error: "Enter a valid approver email address." }, { status: 400 })
    }
    if (approverName && !approverEmail) {
      return NextResponse.json({ error: "An approver email address is required." }, { status: 400 })
    }
    if (!canSelectPoApprover && approverChanged) {
      return NextResponse.json({ error: "Only Finance Team or Full Access can select an invoice approver." }, { status: 403 })
    }
    if (existing && approverChanged && (existing.status === "awaiting_approval" || hasRecordedApproval(existing))) {
      return NextResponse.json({ error: "The approver cannot be changed after the invoice enters approval." }, { status: 409 })
    }
  }
  // The server record is authoritative. A stale browser cache must never
  // overwrite an approved request by putting it back into Awaiting Approval.
  if (
    body.operation !== "create" &&
    existing &&
    incoming.status === "awaiting_approval" &&
    hasRecordedApproval(existing)
  ) {
    return NextResponse.json(
      { error: "This request has already been approved and cannot return to Awaiting Approval." },
      { status: 409 },
    )
  }
  const isNew = body.operation === "create" || !existing
  const isFinanceRequest = functionForModule(incoming.module) === "finance"
  const isPeopleRequest = functionForModule(incoming.module) === "hr"

  // Finance work is intentionally claimed by the person who starts or
  // completes it. Do not let a legacy Finance default assignee pre-assign a
  // newly submitted request; other functions retain their existing default
  // assignment behaviour.
  if (isNew && isFinanceRequest) {
    assignee = { assignedToId: null, assignedToName: null, assignedToEmail: null }
  } else if (isNew && !assignee.assignedToId) {
    const defaultAssignee = getDefaultAssignee(functionForModule(incoming.module))
    if (defaultAssignee) {
      assignee = {
        assignedToId: defaultAssignee.id,
        assignedToName: defaultAssignee.name,
        assignedToEmail: defaultAssignee.email,
      }
    }
  }

  // Claim Finance requests when work starts or completes, and People Team
  // requests whenever a People Team member changes their status. Deriving
  // the assignment from the server-side session prevents a browser payload
  // from assigning a request to a different user.
  const autoAssignment = existing
    && incoming.status !== existing.status
    && (
      (isFinanceRequest && ["in_progress", "completed"].includes(incoming.status))
      || (isPeopleRequest && roleToFunctionId(session.user.role) === "hr")
    )
    ? readUsers().find((user) => user.active && (
      user.id === session.user.id
      || user.email.toLowerCase() === (session.user.email ?? "").toLowerCase()
    ) && roleToFunctionId(user.role) === functionForModule(incoming.module))
    : undefined

  if (autoAssignment) {
    assignee = {
      assignedToId: autoAssignment.id,
      assignedToName: autoAssignment.name,
      assignedToEmail: autoAssignment.email,
    }
  }

  const replayedAutoAssignment = Boolean(existing?.lastAssignment?.autoAssignedAtRevision
    && existing.lastAssignment.autoAssignedAtRevision === incoming.updatedAt && existing.status === incoming.status)
  if (replayedAutoAssignment && existing) {
    assignee = { assignedToId: existing.assignedToId ?? null, assignedToName: existing.assignedToName ?? null, assignedToEmail: existing.assignedToEmail ?? null }
  }
  const permissions = session.user.permissions ?? []
  const has = (permission: string) => session.user.role === "Full Access" || permissions.includes("*") || permissions.includes(permission)
  if (existing && existing.status !== incoming.status) {
    const isRequester = existing.requesterId === session.user.id
    const submitsForApproval = existing.status === "new" && incoming.status === "awaiting_approval"
      && requiresManagerApproval(incoming) && (isRequester || (isFinanceRequest && roleToFunctionId(session.user.role) === "finance"))
    const submitsDraft = existing.status === "draft" && incoming.status === "new" && isRequester
    if (!has("update_status") && !submitsForApproval && !submitsDraft) {
      return NextResponse.json({ error: "Status change is not permitted." }, { status: 403 })
    }
  }
  if (existing && assignee.assignedToId !== (existing.assignedToId ?? null) && !autoAssignment && !has("assign_requests")) {
    return NextResponse.json({ error: "Assignment is not permitted." }, { status: 403 })
  }

  const requesterEmail = isNew
    ? (session.user.email ?? incoming.requesterEmail)
    : (existing?.requesterEmail ?? incoming.requesterEmail)
  const company = getRequestCompany(incoming.module, requesterEmail)
  const isLegacyTravelLetter = incoming.module === "hr_travel_letter"
    && /^HRLTR-\d{10,}-[a-z0-9]+$/i.test(incoming.id)
  const actor = session.user.name || session.user.email || "Portal user"
  const currentHistory = existing?.statusHistory ?? []
  const at = new Date().toISOString()
  const entry = Array.isArray(incoming.statusHistory) ? incoming.statusHistory.at(-1) : undefined
  const note = entry?.status === incoming.status && typeof entry.comment === "string" && !hasRecordedApproval({ statusHistory: [entry] })
    ? entry.comment : undefined
  let statusHistory = currentHistory
  if (isLegacyTravelLetter) {
    statusHistory = incoming.statusHistory
  } else if (!existing || existing.status !== incoming.status) {
    const comment = !existing && incoming.status !== "draft" ? "Submitted" : note
    statusHistory = [...currentHistory, { status: incoming.status, changedBy: actor, changedAt: at, comment }]
  }
  const lastAssignment = (existing?.assignedToId ?? null) !== assignee.assignedToId
    ? { actorId: session.user.id || "", actorName: actor, at, assigneeId: assignee.assignedToId, autoAssignedAtRevision: autoAssignment ? incoming.updatedAt : undefined }
    : existing?.lastAssignment
  const requestToSave = {
    ...incoming,
    ...assignee,
    statusHistory,
    lastAssignment,
    requesterName: existing?.requesterName ?? session.user.name ?? session.user.email ?? "Portal user",
    requesterId: existing?.requesterId ?? session.user.id ?? incoming.requesterId,
    requesterEmail,
    companyId: company?.id,
    companyName: company?.name,
    updatedAt: incoming.updatedAt || new Date().toISOString(),
  }

  if (
    body.operation !== "create" &&
    existing &&
    existing.createdAt !== incoming.createdAt
  ) {
    return NextResponse.json(
      { error: `Request ID ${incoming.id} already exists` },
      { status: 409 }
    )
  }

  // Convert old browser-only Travel letters (HRLTR-<timestamp>-<random>) the
  // first time they reach the shared store. This gives them the current
  // HR-LTR-YYYY-MM-#### format and repairs the linked Travel request at the
  // same time. clientRequestId makes repeated syncs
  // idempotent.
  if (isLegacyTravelLetter) {
    const linkedTravelRequestId = (incoming.payload as any)?.linkedTravelRequestId
    if (!linkedTravelRequestId || !canAccessRequest(session.user, linkedTravelRequestId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const alreadyMigrated = requestStore.getAll().find((item) =>
      item.module === "hr_travel_letter"
      && (item.payload as any)?.linkedTravelRequestId === linkedTravelRequestId
    )
    if (alreadyMigrated && !canAccessRequest(session.user, alreadyMigrated.id)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const saved = alreadyMigrated ?? requestStore.create({
      ...requestToSave,
      clientRequestId: requestToSave.clientRequestId ?? incoming.id,
    })

    if (linkedTravelRequestId) {
      const travel = requestStore.get(linkedTravelRequestId)
      if (travel && (travel.payload as any)?.linkedHrLetterRequestId !== saved.id) {
        requestStore.upsert({
          ...travel,
          payload: { ...(travel.payload as any), linkedHrLetterRequestId: saved.id },
          updatedAt: new Date().toISOString(),
        })
      }
    }
    // The sequential record is the canonical replacement. Remove the old
    // timestamp-style record so the People HR Letter queue never shows the
    // same Travel letter twice.
    if (saved.id !== incoming.id) {
      requestStore.remove(incoming.id)
    }
    return NextResponse.json({ request: saved })
  }

  const saved = body.operation === "create"
    ? requestStore.create(requestToSave)
    : requestStore.upsert(requestToSave)

  if (existing || body.operation === "create") {
    await notifySavedRequest(existing, saved, session.user, publicBaseUrl(req).origin)
  }

  // This server route is the authoritative state transition for every
  // Administration, People and Finance request. Delivering here means a
  // browser refresh or navigation cannot lose the feedback email.
  const enteredCompletedState = Boolean(
    existing
    && ["completed", "delivered"].includes(saved.status)
    && !["completed", "delivered"].includes(existing.status),
  )
  const feedbackSurvey = enteredCompletedState
    ? await deliverFeedbackSurveyForRequest(saved)
    : undefined

  // Normal background synchronisation also uses this endpoint. Only audit a
  // creation or an explicitly identified user action; otherwise sync retries
  // would falsely appear as edits to unrelated requests.
  if (isNew || body.audit?.action === "cc_recipients_updated") {
    logServerAudit({
      actor: session.user.name ?? session.user.email ?? "System",
      actorEmail: session.user.email ?? "",
      action: isNew ? "request_created" : "cc_recipients_updated",
      targetId: saved.id,
      targetTitle: saved.title,
      details: isNew ? `${saved.module} request created` : String(body.audit?.details ?? ""),
      category: "request",
      outcome: "success",
    })
  }

  if (autoAssignment && existing) {
    const previousAssignee = existing.assignedToName ?? existing.assignedToEmail ?? "Unassigned"
    logServerAudit({
      actor: session.user.name ?? session.user.email ?? "System",
      actorEmail: session.user.email ?? "",
      action: "request_auto_assigned",
      targetId: saved.id,
      targetTitle: saved.title,
      details: `Status changed from ${existing.status} to ${saved.status}; assignee automatically changed from ${previousAssignee} to ${autoAssignment.name}.`,
      category: "request",
      outcome: "success",
    })
  }

  return NextResponse.json({ request: saved, feedbackSurvey })
}

/**
 * DELETE /api/requests?id=XYZ
 * Removes a single request. Currently unused by the UI but exposed for the
 * Database admin page's Clear flow.
 */
export async function DELETE(req: Request) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Permanent-delete is admin-only. Requires Full Access OR manage_users
  // OR the `*` wildcard — same gate as the rest of the user-management API.
  const perms = (session.user.permissions as string[] | undefined) ?? []
  const role = session.user.role
  const isAdmin = role === "Full Access" || perms.includes("*") || perms.includes("manage_users")
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  const moduleId = url.searchParams.get("module")
  const requestType = url.searchParams.get("requestType")

  // ?module=foo — wipe every request in that module (used by the per-module
  // Clear buttons on Admin → Database).
  if (moduleId) {
    const all = requestStore.getAll()
    const matchesRequestedType = (request: typeof all[number]) => {
      if (request.module !== moduleId) return false
      const payload = (request.payload ?? {}) as Record<string, unknown>
      if (requestType === "shipping_import") return payload.direction !== "sending"
      if (requestType === "shipping_export") return payload.direction === "sending"
      if (requestType === "hr_onboarding") return payload.hrType === "onboarding"
      if (requestType === "hr_offboarding") return payload.hrType === "offboarding"
      return requestType === null
    }
    if (requestType && !["shipping_import", "shipping_export", "hr_onboarding", "hr_offboarding"].includes(requestType)) {
      return NextResponse.json({ error: "Invalid request type" }, { status: 400 })
    }
    const remaining = all.filter((request) => !matchesRequestedType(request))
    requestTombstoneStore.record(all.filter(matchesRequestedType).map((request) => request.id))
    requestStore.bulkReplace(remaining)
    const label = requestType ?? moduleId
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: moduleId, targetTitle: "Module requests deleted", details: `${all.length - remaining.length} ${label} request(s) deleted`, category: "request", outcome: "success" })
    return NextResponse.json({ success: true, removed: all.length - remaining.length })
  }

  // No id and no module — wipe everything.
  if (!id) {
    requestTombstoneStore.record(requestStore.getAll().map((request) => request.id))
    requestStore.clear()
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: "", targetTitle: "All requests deleted", details: "All requests permanently deleted", category: "request", outcome: "success" })
    return NextResponse.json({ success: true, cleared: "all" })
  }

  // Single-id permanent delete — save a snapshot to the recycle bin first
  // so the admin can restore it if deleted by mistake.
  const allRequests = requestStore.getAll()
  const toDelete = allRequests.find((r) => r.id === id)
  if (toDelete) {
    requestTombstoneStore.record([id])
    const actor = session.user.name ?? session.user.email ?? "Admin"
    deletedRequestStore.save(toDelete, actor)
  }

  const removed = requestStore.remove(id)
  if (removed && toDelete) {
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: id, targetTitle: toDelete.title, details: `${toDelete.module} request permanently deleted`, category: "request", outcome: "success" })
  }
  return NextResponse.json({ success: removed })
}
