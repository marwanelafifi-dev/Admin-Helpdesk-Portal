import { type NextRequest, NextResponse } from "next/server"
import { canAccessRequest, companyScopedRequests, visibleRequests } from "@/lib/requestAccess"
import { notifySavedRequest } from "@/lib/requestEventEmail"
import { deliverRequestApprovalEmail } from "@/lib/requestApprovalEmail"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { auth } from "@/auth"
import { requestStore } from "@/lib/requestStore"
import { deletedRequestStore } from "@/lib/deletedRequestStore"
import { requestTombstoneStore } from "@/lib/requestTombstoneStore"
import { authorizeDatabaseMaintenance } from "@/lib/databasePurge"
import { canManageUsers } from "@/lib/access"
import { isPlatformOwner } from "@/lib/accountManagement"
import { getDefaultAssignee, readUsers } from "@/lib/userStore"
import type { EngineRequest } from "@/services/engineService"
import { getRequestCompany } from "@/lib/userCompany"
import { functionForModule, requiresManagerApproval, MODULE_REGISTRY, roleToFunctionId } from "@/lib/functionRegistry"
import { logServerAudit } from "@/lib/serverAuditLog"
import { hasRecordedApproval, hasStartedApproval, isSameApprovalMailbox, managerApprovalDate } from "@/lib/approvalRules"
import { resolveRequestManagerEmail } from "@/lib/requestManager"
import { deliverFeedbackSurveyForRequest } from "@/lib/feedbackSurveyDelivery"
import { isDeepStrictEqual } from "node:util"
import { attachmentStore } from "@/lib/attachmentStore"
import { getFileSize } from "@/lib/fileStorage"
import { canModifyRequestDetails, isDocumentDraft, missingSubmissionDocuments, requiresSubmissionDocuments, validInitialRequestStatus } from "@/lib/requestWritePolicy"
import { REQUIRED_DOCUMENTS_LABEL, REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"
import { canCreateHrTravelLetter } from "@/lib/hrTravelLetterPolicy"
import { autoCreateHrLetterFromTravel } from "@/lib/hrLetterAutoCreate"
import { loadSettingsServer } from "@/lib/settingsServer"

export const runtime = "nodejs"

// Keep imports in sync with every function's registered request modules.
const REQUEST_MODULES = new Set(Object.keys(MODULE_REGISTRY))
const REQUEST_STATUSES = new Set(["draft", "new", "in_progress", "on_hold", "in_customs", "in_transit", "awaiting_approval", REQUIRED_DOCUMENTS_STATUS, "delivered", "completed", "cancelled"])

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0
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

export async function GET(req: Request) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const id = new URL(req.url).searchParams.get("id")
  const record = id ? requestStore.get(id) : undefined
  const records = id ? (record ? [record] : []) : requestStore.getAll()
  const requests = visibleRequests(session.user, records, Boolean(id))

  if (id) {
    const request = requests.find((item) => item.id === id)
    if (!request) {
      // Return an explicit access result when the record exists but is outside
      // the caller's scope. The client uses this to show a clear restricted
      // screen instead of falling back to browser-cached confidential data.
      const existsButRestricted = record && companyScopedRequests(session.user, [record]).length > 0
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
 * Creates, imports, or updates requests. Status updates apply to the current
 * stored record using the previous status supplied by the client.
 */
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = (await req.json()) as {
    operation?: "create" | "upsert" | "import" | "update_status"
    request?: EngineRequest
    requests?: EngineRequest[]
    transition?: { id: string; previousStatus: string; status: EngineRequest["status"]; comment?: string }
    audit?: { action: string; details?: string }
    module?: string
  }

  if (body.operation === "import") {
    if (!isPlatformOwner(session.user.role)) {
      return NextResponse.json({ error: "Full Access is required to import historical requests." }, { status: 403 })
    }
    const denied = authorizeDatabaseMaintenance(req, session.user, "request-import", "restore")
    if (denied) return denied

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

  const statusOnly = body?.operation === "update_status"
  const transition = statusOnly ? body.transition : undefined
  if (statusOnly && (!isNonEmptyString(transition?.id) || !REQUEST_STATUSES.has(transition?.status ?? ""))) {
    return NextResponse.json({ error: "Invalid status update." }, { status: 400 })
  }
  const requestId = transition?.id ?? body?.request?.id
  if (!requestId) {
    return NextResponse.json({ error: "Missing request payload" }, { status: 400 })
  }

  const existing = requestStore.get(requestId)
  if (existing && !canAccessRequest(session.user, existing.id)) {
    return NextResponse.json({ error: "You do not have access to this request." }, { status: 403 })
  }
  let incoming = body.request
  if (transition) {
    if (!existing) {
      return NextResponse.json({ error: "Request not found." }, { status: 404 })
    }
    if (transition.status === "awaiting_approval" && hasRecordedApproval(existing)) {
      return NextResponse.json({ error: "This request has already been approved and cannot return to Awaiting Approval." }, { status: 409 })
    }
    if (existing.status !== transition.previousStatus) {
      return NextResponse.json({ error: "The request status changed. Refresh and try again." }, { status: 409 })
    }
    if (existing.status === transition.status) {
      return NextResponse.json({ request: existing })
    }
    incoming = {
      ...existing,
      status: transition.status,
    }
  }
  if (!incoming) {
    return NextResponse.json({ error: "Missing request payload" }, { status: 400 })
  }
  if (body.operation === "upsert" && existing && existing.status !== incoming.status) {
    return NextResponse.json({ error: "The request status changed. Refresh before editing this request." }, { status: 409 })
  }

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
  const permissions = session.user.permissions ?? []
  const has = (permission: string) => session.user.role === "Full Access" || permissions.includes("*") || permissions.includes(permission)
  const isRequester = Boolean(existing && session.user.email && existing.requesterEmail?.trim().toLowerCase() === session.user.email.trim().toLowerCase())
  if ((!existing || incoming.status !== existing.status) && !REQUEST_STATUSES.has(incoming.status)) {
    return NextResponse.json({ error: "Invalid request status" }, { status: 400 })
  }
  if (existing && existing.module !== incoming.module) {
    return NextResponse.json({ error: "A saved request must stay in its original portal module." }, { status: 409 })
  }
  const isLegacyTravelLetter = incoming.module === "hr_travel_letter" && /^HRLTR-\d{10,}-[a-z0-9]+$/i.test(incoming.id)
  if (isLegacyTravelLetter && !statusOnly) {
    if (body.operation === "create" && existing) {
      return NextResponse.json({ error: "A request with this ID already exists." }, { status: 409 })
    }
    const sourceId = existing?.payload.linkedTravelRequestId ?? incoming.payload?.linkedTravelRequestId
    if (typeof sourceId !== "string" || !canAccessRequest(session.user, sourceId)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const source = requestStore.get(sourceId)
    if (!source || !canCreateHrTravelLetter(source)) {
      return NextResponse.json({ error: "The travel request must be in processing before creating its HR letter." }, { status: 409 })
    }
    const ownsTravel = Boolean(session.user.email && source.requesterEmail?.toLowerCase() === session.user.email.toLowerCase())
    if (!ownsTravel && !has("update_status")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const peopleTeam = loadSettingsServer().supportFunctionAvailability.people
    if (!peopleTeam.enabled) {
      return NextResponse.json({ error: peopleTeam.unavailableMessage || "People Team is currently unavailable." }, { status: 409 })
    }
    const result = await autoCreateHrLetterFromTravel(sourceId, incoming.id)
    if (!result) return NextResponse.json({ error: "The linked travel request is no longer eligible." }, { status: 409 })
    if (result.created) {
      logServerAudit({
        actor: session.user.name ?? session.user.email ?? "Portal user", actorEmail: session.user.email ?? "",
        action: "request_created", targetId: result.letter.id, targetTitle: result.letter.title,
        details: "HR Travel Letter created from linked Travel request", category: "request", outcome: "success",
      })
    }
    if (!canAccessRequest(session.user, result.letter.id)) return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    return NextResponse.json({ request: result.letter })
  }
  if (!existing && !validInitialRequestStatus(incoming.status)) {
    return NextResponse.json({ error: "New requests must start as new or draft." }, { status: 400 })
  }
  if (!existing && requiresSubmissionDocuments(incoming.module) && incoming.status !== "draft") {
    return NextResponse.json({ error: "Upload the required documents to a draft before submitting." }, { status: 400 })
  }
  if (incoming.module === "shipping" && (!existing || isDocumentDraft(existing))) {
    const direction = incoming.payload?.direction
    if (direction !== "sending" && direction !== "receiving") {
      return NextResponse.json({ error: "Select a shipping direction." }, { status: 400 })
    }
    if (existing?.payload?.direction && existing.payload.direction !== direction) {
      return NextResponse.json({ error: "This draft must keep its original shipping direction." }, { status: 409 })
    }
  }
  const submitsDocumentDraft = Boolean(existing && isDocumentDraft(existing) && incoming.status !== "draft")
  if (submitsDocumentDraft) {
    const email = session.user.email
    if (!isRequester || !email || incoming.status !== "new") {
      return NextResponse.json({ error: "Only the requester can submit this draft as a new request." }, { status: 403 })
    }
    const missing = missingSubmissionDocuments(incoming, email, id => {
      const stored = attachmentStore.getById(id)
      if (!stored || stored.requestId !== incoming.id || stored.sizeBytes <= 0) return undefined
      try {
        return getFileSize(stored.filePath) === stored.sizeBytes ? stored : undefined
      } catch {
        return undefined
      }
    })
    if (missing.length) {
      return NextResponse.json({ error: `Upload the required documents: ${missing.join(", ")}.` }, { status: 400 })
    }
  }
  if (existing) {
    if (functionForModule(existing.module) === "finance" && hasStartedApproval(existing) &&
        (existing.title !== incoming.title || !isDeepStrictEqual(existing.payload, incoming.payload))) {
      return NextResponse.json({ error: "Finance request details are locked after approval starts. Submit a new request for any changes." }, { status: 409 })
    }
    if (!canModifyRequestDetails(existing, incoming, { canEdit: has("edit_request"), isRequester, email: session.user.email }, id => attachmentStore.getById(id))) {
      return NextResponse.json({ error: "Editing request details is not permitted." }, { status: 403 })
    }
    if (!isDeepStrictEqual(incoming.adminCc ?? [], existing.adminCc ?? []) && !has("manage_cc")) {
      return NextResponse.json({ error: "Managing CC recipients is not permitted." }, { status: 403 })
    }
  } else if (assignee.assignedToId && !has("assign_requests")) {
    return NextResponse.json({ error: "Assignment is not permitted." }, { status: 403 })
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
  if (!statusOnly && assignee.assignedToId) {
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
  } else if (!assignee.assignedToId) {
    assignee = { assignedToId: null, assignedToName: null, assignedToEmail: null }
  }
  if (body.operation !== "create" && !existing && requestTombstoneStore.has(incoming.id)) {
    return NextResponse.json({ error: "This request was permanently deleted.", code: "REQUEST_DELETED" }, { status: 410 })
  }
  if (!statusOnly && incoming.module === "finance_invoice_payment") {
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
    if (approverEmail && approverChanged && isSameApprovalMailbox(approverEmail, existing?.requesterEmail ?? session.user.email)) {
      return NextResponse.json({ error: "The requester cannot be their own approver." }, { status: 400 })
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
    managerApprovalDate(existing)
  ) {
    return NextResponse.json(
      { error: "This request has already been approved and cannot return to Awaiting Approval." },
      { status: 409 },
    )
  }
  const isNew = body.operation === "create" || !existing
  const isFinanceRequest = functionForModule(incoming.module) === "finance"
  const isPeopleRequest = functionForModule(incoming.module) === "hr"
  if (incoming.status === REQUIRED_DOCUMENTS_STATUS && existing?.status !== incoming.status &&
    (!isFinanceRequest || !existing || existing.status === "draft")) {
    return NextResponse.json({ error: `${REQUIRED_DOCUMENTS_LABEL} is available for submitted Finance requests.` }, { status: 400 })
  }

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

  const replayedAutoAssignment = Boolean(!statusOnly && existing?.lastAssignment?.autoAssignedAtRevision
    && existing.lastAssignment.autoAssignedAtRevision === incoming.updatedAt && existing.status === incoming.status)
  if (replayedAutoAssignment && existing) {
    assignee = { assignedToId: existing.assignedToId ?? null, assignedToName: existing.assignedToName ?? null, assignedToEmail: existing.assignedToEmail ?? null }
  }
  if (existing && existing.status !== incoming.status) {
    const needsApproval = requiresManagerApproval(incoming)
    const submitsForApproval = existing.status === "new" && incoming.status === "awaiting_approval"
      && needsApproval && (isRequester || (isFinanceRequest && roleToFunctionId(session.user.role) === "finance"))
    const submitsDraft = existing.status === "draft" && incoming.status === "new" && isRequester
    if (!has("update_status") && !submitsForApproval && !submitsDraft) {
      return NextResponse.json({ error: "Status change is not permitted." }, { status: 403 })
    }
    if (incoming.status === "awaiting_approval" && !needsApproval) {
      return NextResponse.json({ error: "This request does not require manager approval. Move it to In Progress instead." }, { status: 400 })
    }
    if (incoming.status === "awaiting_approval" && !resolveRequestManagerEmail({ ...incoming, requesterEmail: existing.requesterEmail })) {
      return NextResponse.json({ error: "Select an eligible approver before requesting approval." }, { status: 400 })
    }
  }
  if (existing && assignee.assignedToId !== (existing.assignedToId ?? null) && !autoAssignment && !has("assign_requests")) {
    return NextResponse.json({ error: "Assignment is not permitted." }, { status: 403 })
  }

  const requesterEmail = isNew
    ? (session.user.email ?? incoming.requesterEmail)
    : (existing?.requesterEmail ?? incoming.requesterEmail)
  const company = getRequestCompany(incoming.module, requesterEmail)
  if (!existing && incoming.module === "hr_travel_letter") {
    return NextResponse.json({ error: "HR travel letters are created from the linked travel request." }, { status: 403 })
  }
  const actor = session.user.name || session.user.email || "Portal user"
  const currentHistory = existing?.statusHistory ?? []
  const at = new Date().toISOString()
  const entry = Array.isArray(incoming.statusHistory) ? incoming.statusHistory.at(-1) : undefined
  const proposedNote = transition ? transition.comment : entry?.status === incoming.status ? entry.comment : undefined
  const note = typeof proposedNote === "string" && !hasRecordedApproval({ statusHistory: [{ comment: proposedNote }] })
    ? proposedNote : undefined
  let statusHistory = currentHistory
  if (!existing || existing.status !== incoming.status) {
    const comment = submitsDocumentDraft || (!existing && incoming.status !== "draft") ? "Submitted" : note
    statusHistory = [...currentHistory, {
      status: incoming.status, changedBy: actor, changedAt: at, comment,
      ...(incoming.status === REQUIRED_DOCUMENTS_STATUS && existing ? { previousStatus: existing.status } : {}),
    }]
  }
  const lastAssignment = (existing?.assignedToId ?? null) !== assignee.assignedToId
    ? { actorId: session.user.id || "", actorName: actor, at, assigneeId: assignee.assignedToId, autoAssignedAtRevision: autoAssignment && !statusOnly ? incoming.updatedAt : undefined }
    : existing?.lastAssignment
  const previousComments = existing?.commentHistory ?? []
  const proposedComments = incoming.commentHistory ?? []
  const lastComment = proposedComments.at(-1)
  const commentHistory = existing && proposedComments.length === previousComments.length + 1 &&
    isDeepStrictEqual(proposedComments.slice(0, -1), previousComments) &&
    lastComment?.action === "comment_added" && lastComment.changedBy === session.user.id
    ? [...previousComments, { ...lastComment, changedBy: session.user.id, changedAt: at }]
    : previousComments
  const autoCc = existing?.module === "travel" && existing.status !== "in_progress" && incoming.status === "in_progress"
  const adminCc = existing ? [...(has("manage_cc") ? incoming.adminCc ?? [] : existing.adminCc ?? [])] : []
  if (autoCc && !adminCc.some(email => email.trim().toLowerCase() === "ap@si-ware.com")) adminCc.push("ap@si-ware.com")
  const payload = { ...incoming.payload }
  if (incoming.module === "travel") {
    delete payload.linkedHrLetterRequestId
    if (existing?.payload.linkedHrLetterRequestId) payload.linkedHrLetterRequestId = existing.payload.linkedHrLetterRequestId
  }
  if (existing && incoming.module === "hr_travel_letter") payload.linkedTravelRequestId = existing.payload.linkedTravelRequestId
  const requestToSave = {
    ...(existing ?? {}),
    id: incoming.id,
    module: incoming.module,
    title: incoming.title,
    payload,
    clientRequestId: existing?.clientRequestId ?? incoming.clientRequestId,
    createdAt: existing?.createdAt ?? at,
    ...assignee,
    statusHistory,
    status: existing ? incoming.status : incoming.status === "draft" ? "draft" as const : "new" as const,
    adminCc,
    commentCcRecipients: existing ? (has("manage_cc") ? incoming.commentCcRecipients : existing.commentCcRecipients) : [],
    commentHistory,
    lastAssignment,
    requesterName: existing?.requesterName ?? session.user.name ?? session.user.email ?? "Portal user",
    requesterId: existing?.requesterId ?? session.user.id ?? incoming.requesterId,
    requesterEmail,
    companyId: company?.id,
    companyName: company?.name,
    updatedAt: at,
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

  let saved: EngineRequest
  try {
    saved = body.operation === "create"
      ? requestStore.create(requestToSave)
      : requestStore.upsert(requestToSave, existing ?? null)
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_CREATION_CONFLICT") {
      return NextResponse.json({ error: "Request creation conflict" }, { status: 409 })
    }
    if (error instanceof Error && error.message === "REQUEST_CONFLICT") {
      return NextResponse.json({ error: "The request changed. Refresh and try again." }, { status: 409 })
    }
    throw error
  }

  if (statusOnly && saved.status !== incoming.status) {
    return NextResponse.json({ error: "The request status changed. Refresh and try again." }, { status: 409 })
  }

  const warnings: string[] = []
  const origin = publicBaseUrl(req).origin
  if (existing || body.operation === "create") {
    try {
      await notifySavedRequest(existing, saved, session.user, origin)
    } catch (error) {
      console.error("[request-status] Update notification failed", saved.id, error)
      warnings.push("The request update notification could not be delivered.")
    }
  }

  if (statusOnly && existing?.status !== saved.status && saved.status === "awaiting_approval") {
    try {
      const approval = await deliverRequestApprovalEmail(saved, origin)
      if (!approval.ok) throw new Error(approval.error)
    } catch (error) {
      console.error("[request-status] Approval email failed", saved.id, error)
      warnings.push("The approval email could not be sent. Use Resend Approval Email on the request.")
    }
  }

  if (statusOnly && existing?.status !== "in_progress" && saved.status === "in_progress" && canCreateHrTravelLetter(saved)) {
    try {
      const result = await autoCreateHrLetterFromTravel(saved.id)
      if (!result) warnings.push("The linked HR letter could not be created.")
    } catch (error) {
      console.error("[request-status] Linked HR letter creation failed", saved.id, error)
      warnings.push("The linked HR letter could not be created.")
    }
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
    ? await deliverFeedbackSurveyForRequest(saved).catch(error => {
      console.error("[request-status] Feedback survey failed", saved.id, error)
      warnings.push("The feedback survey could not be sent.")
      return undefined
    })
    : undefined
  if (feedbackSurvey?.outcome === "failed") warnings.push("The feedback survey could not be sent.")

  // Normal background synchronisation also uses this endpoint. Only audit a
  // creation or an explicitly identified user action; otherwise sync retries
  // would falsely appear as edits to unrelated requests.
  const createdRequest = submitsDocumentDraft || (isNew && !isDocumentDraft(saved))
  if (createdRequest || body.audit?.action === "cc_recipients_updated") {
    logServerAudit({
      actor: session.user.name ?? session.user.email ?? "System",
      actorEmail: session.user.email ?? "",
      action: createdRequest ? "request_created" : "cc_recipients_updated",
      targetId: saved.id,
      targetTitle: saved.title,
      details: createdRequest ? `${saved.module} request created` : String(body.audit?.details ?? ""),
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

  return NextResponse.json({ request: saved, feedbackSurvey, warnings })
}

/**
 * DELETE /api/requests?id=XYZ
 * Removes a single request. Currently unused by the UI but exposed for the
 * Database admin page's Clear flow.
 */
export async function DELETE(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const actor = session.user

  const url = new URL(req.url)
  const id = url.searchParams.get("id")
  const moduleId = url.searchParams.get("module")
  const requestType = url.searchParams.get("requestType")
  if (id === "" || moduleId === "" || (id !== null && (moduleId !== null || requestType !== null)) ||
      (moduleId === null && requestType !== null)) {
    return NextResponse.json({ error: "Invalid deletion scope" }, { status: 400 })
  }
  if (id === null) {
    const denied = authorizeDatabaseMaintenance(req, session.user, moduleId ?? "requests")
    if (denied) return denied
  } else if (!canManageUsers(session.user.role, session.user.permissions) || !canAccessRequest(session.user, id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  // ?module=foo — wipe every request in that module (used by the per-module
  // Clear buttons on Admin → Database).
  if (moduleId) {
    if (!REQUEST_MODULES.has(moduleId)) {
      return NextResponse.json({ error: "Invalid request module" }, { status: 400 })
    }
    const matchesRequestedType = (request: EngineRequest) => {
      if (request.module !== moduleId) return false
      const payload = (request.payload ?? {}) as Record<string, unknown>
      if (requestType === "shipping_import") return payload.direction !== "sending"
      if (requestType === "shipping_export") return payload.direction === "sending"
      if (requestType === "hr_onboarding") return payload.hrType === "onboarding"
      if (requestType === "hr_offboarding") return payload.hrType === "offboarding"
      return requestType === null
    }
    if (requestType !== null && !(moduleId === "shipping" && ["shipping_import", "shipping_export"].includes(requestType))
      && !(moduleId === "hr" && ["hr_onboarding", "hr_offboarding"].includes(requestType))) {
      return NextResponse.json({ error: "Invalid request type" }, { status: 400 })
    }
    const removed = requestStore.purgeMatching(matchesRequestedType)
    const label = requestType ?? moduleId
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: moduleId, targetTitle: "Module requests deleted", details: `${removed} ${label} request(s) deleted`, category: "request", outcome: "success" })
    return NextResponse.json({ success: true, removed })
  }

  // No id and no module — wipe everything.
  if (!id) {
    requestStore.purgeMatching(() => true)
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: "", targetTitle: "All requests deleted", details: "All requests permanently deleted", category: "request", outcome: "success" })
    return NextResponse.json({ success: true, cleared: "all" })
  }

  const toDelete = requestStore.get(id)
  const removed = toDelete && requestStore.remove(id, record => {
    if (!visibleRequests(actor, [record], true).length) return false
    requestTombstoneStore.record([id])
    deletedRequestStore.save(record, actor.name ?? actor.email ?? "Admin")
    return true
  })
  if (removed && toDelete) {
    logServerAudit({ actor: session.user.name ?? session.user.email ?? "System", actorEmail: session.user.email ?? "", action: "request_deleted", targetId: id, targetTitle: toDelete.title, details: `${toDelete.module} request permanently deleted`, category: "request", outcome: "success" })
  }
  return NextResponse.json({ success: Boolean(removed) })
}
