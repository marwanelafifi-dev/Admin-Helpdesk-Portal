/**
 * Request API and in-memory browser cache.
 */

import { logAuditEvent } from "@/lib/auditLog"
import { getRequestCompany, type CompanyId } from "@/lib/userCompany"
import { companyFromEmail } from "@/lib/company"
import { requiresManagerApproval } from "@/lib/functionRegistry"
import { hasRecordedApproval } from "@/lib/approvalRules"

// â"€â"€â"€ Types â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

export type RequestStatus =
  | "draft"
  | "new"
  | "in_progress"
  | "on_hold"
  | "in_customs"
  | "in_transit"
  | "awaiting_approval"
  | "delivered"
  | "completed"
  | "cancelled"

export type RequestModule =
  | "shipping"
  | "maintenance"
  | "purchase"
  | "event"
  | "travel"
  | "hr"
  | "hr_general"
  | "hr_letter"
  | "general"
  | "finance_reimbursement"
  | "finance_travel_reimbursement"
  | "finance_invoice_payment"

export interface StatusChange {
  status: RequestStatus
  changedBy: string
  changedAt: string
  comment?: string
}

export interface CommentActivity {
  id: string
  action: 'comment_added'
  changedBy: string
  changedAt: string
}

export interface CommentCcRecipient {
  email: string
  addedByName: string
  addedByEmail: string
  addedAt: string
}

export interface EngineRequest<T = Record<string, unknown>> {
  id: string
  /** Stable key used to make retried create requests idempotent. */
  clientRequestId?: string
  module: RequestModule | string
  title: string
  status: RequestStatus
  requesterId: string
  requesterName: string
  requesterEmail: string
  /** Company snapshot. Shipping always defaults to Si-Ware Systems. */
  companyId?: CompanyId
  companyName?: "Si-Ware Systems" | "BUCHI"
  /** Module-specific fields live here — the "Extension" layer */
  payload: T
  statusHistory: StatusChange[]
  commentHistory: CommentActivity[]
  /** Admin-added CC recipients (editable from request detail page) */
  adminCc: string[]
  /** Attribution for recipients added from the Comments tab. */
  commentCcRecipients?: CommentCcRecipient[]
  lastAssignment?: { actorId: string; actorName: string; at: string; assigneeId: string | null; autoAssignedAtRevision?: string }
  /** Currently assigned team member, if any. */
  assignedToId?: string | null
  assignedToName?: string | null
  assignedToEmail?: string | null
  createdAt: string
  updatedAt: string
}

export interface SubmitMeta {
  title: string
  requesterId?: string
  requesterName?: string
  requesterEmail?: string
}

// â"€â"€â"€ Internal constants â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€


const MODULE_PREFIX: Record<string, string> = {
  shipping:    "SHP",
  maintenance: "MNT",
  purchase:    "PRC",
  event:       "EVT",
  travel:      "TRV",
  hr:          "HR",
  hr_general:  "HRG",
  hr_letter:   "HRL",
  finance_reimbursement: "REI",
  finance_travel_reimbursement: "TRE",
  finance_invoice_payment: "INV",
  general:     "GEN",
}

// â"€â"€â"€ ID generation â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

function generateId(module: string): string {
  const prefix = MODULE_PREFIX[module] ?? "REQ"
  const year = new Date().getFullYear()
  const pattern = new RegExp(`^${prefix}-${year}-(\\d{4})$`)
  const currentMax = readAll().reduce((max, req) => {
    const match = req.id.match(pattern)
    if (!match) return max
    const n = Number(match[1])
    return Number.isFinite(n) ? Math.max(max, n) : max
  }, 0)
  const next = String(currentMax + 1).padStart(4, "0")
  return `${prefix}-${year}-${next}`
}

// ─── localStorage helpers ────────────────────────────────────────────────────

let cachedRequests: EngineRequest[] = []
let cacheOwner: string | null | undefined
let cacheGeneration = 0
const pendingPushes = new Map<string, EngineRequest>()

function readAll(): EngineRequest[] {
  return typeof window === "undefined" ? [] : cachedRequests
}

function writeAll(requests: EngineRequest[]): void {
  if (typeof window === "undefined") return
  cachedRequests = requests.slice()
  if (pendingPushes.size === 0) window.dispatchEvent(new Event("arp:storage"))
}

export function clearRequestCache(): void {
  if (typeof window === "undefined") return
  cacheGeneration++
  pendingPushes.clear()
  try {
    localStorage.removeItem("arp_requests")
    localStorage.removeItem("arp_pending_push")
    sessionStorage.removeItem("company-portal:request-submission-success")
  } catch {}
  writeAll([])
}

export function setRequestCacheOwner(userId: string | null): boolean {
  if (cacheOwner === userId) return false
  cacheOwner = userId
  clearRequestCache()
  return true
}

export function cacheAuthorizedRequest(request: EngineRequest): void {
  const local = readAll().filter(item => item.id !== request.id)
  writeAll([...local, request])
}

export async function fetchAuthorizedRequest(id: string, signal?: AbortSignal): Promise<EngineRequest> {
  const generation = cacheGeneration
  const response = await fetch(`/api/requests?id=${encodeURIComponent(id)}`, { cache: "no-store", signal })
  if (generation !== cacheGeneration) throw new Error("Your portal session changed. Please try again.")
  if ([401, 403, 404, 410].includes(response.status)) {
    pendingPushes.delete(id)
    writeAll(readAll().filter(request => request.id !== id))
    throw new Error(response.status === 401 || response.status === 403 ? "Access restricted" : "Request not found")
  }
  if (!response.ok) throw new Error("Could not load the request.")
  const body = await response.json()
  if (generation !== cacheGeneration || signal?.aborted) throw new Error("The request view changed. Please try again.")
  if (body?.request?.id !== id) throw new Error("Request not found")
  cacheAuthorizedRequest(body.request)
  return body.request
}

function markPending(request: EngineRequest): void {
  pendingPushes.set(request.id, request)
}

export async function retryPendingPushes(): Promise<void> {
  if (typeof window === "undefined") return
  const generation = cacheGeneration
  for (const request of [...pendingPushes.values()]) {
    if (generation !== cacheGeneration) return
    await pushToServer(request)
  }
}

export async function pushToServer(
  request: EngineRequest,
  audit?: { action: "cc_recipients_updated"; details: string },
): Promise<boolean> {
  if (typeof window === "undefined") return false
  const generation = cacheGeneration
  // Callers mark pending before writing locally. Keep this as a fallback for
  // retries and older call paths.
  if (!pendingPushes.has(request.id)) markPending(request)
  const ATTEMPTS = 3
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (generation !== cacheGeneration) return false
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request, audit }),
      })
      if (generation !== cacheGeneration) return false
      if (res.status >= 400 && res.status < 500) {
        if (pendingPushes.get(request.id) === request) {
          pendingPushes.delete(request.id)
          writeAll(readAll().filter(item => item.id !== request.id))
          void syncFromServer()
        }
        return false
      }
      if (!res.ok) {
        if (attempt < ATTEMPTS - 1) { await new Promise(r => setTimeout(r, (attempt + 1) * 2000)); continue }
        return false
      }
      const json = await res.json()
      if (generation !== cacheGeneration) return false
      const saved = json?.request as EngineRequest | undefined
      const isLatestPush = pendingPushes.get(request.id) === request
      if (isLatestPush) {
        pendingPushes.delete(request.id)
      }
      if (!saved) {
        // Push succeeded but no body — notify listeners now that pending is clear
        if (pendingPushes.size === 0) try { window.dispatchEvent(new Event("arp:storage")) } catch {}
        return true
      }

      // Only mirror this response if no newer update for the same request was
      // queued while the network call was in flight.
      if (isLatestPush) {
        const local = readAll()
        const idx = local.findIndex((r) => r.id === saved.id)
        if (idx >= 0) {
          local[idx] = { ...local[idx], ...saved }
          writeAll(local)
        }
      }

      // Notify listeners now that the push is complete and server has latest data
      if (pendingPushes.size === 0) {
        try { window.dispatchEvent(new Event("arp:storage")) } catch {}
      }
      return true
    } catch {
      if (attempt < ATTEMPTS - 1) await new Promise(r => setTimeout(r, (attempt + 1) * 2000))
    }
  }
  // Push failed after all retries — leave in pendingPushes so syncFromServer preserves it.
  return false
}

async function createOnServer<T extends Record<string, unknown>>(
  request: EngineRequest<T>
): Promise<EngineRequest<T>> {
  const ATTEMPTS = 3
  const generation = cacheGeneration
  let lastError: Error | null = null

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (generation !== cacheGeneration) throw new Error("Your portal session changed. Please try again.")
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "create", request }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => null)
        throw new Error(body?.error ?? `Request creation failed (${res.status})`)
      }

      const json = await res.json()
      if (generation !== cacheGeneration) throw new Error("Your portal session changed. Please try again.")
      const saved = json?.request as EngineRequest<T> | undefined
      if (!saved?.id) throw new Error("Server did not return the created request")
      return saved
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Request creation failed")
      if (attempt < ATTEMPTS - 1) {
        await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 1000))
      }
    }
  }

  throw lastError ?? new Error("Request creation failed")
}

/**
 * Fetch all requests from the server and overwrite the local cache.
 * Resolves after the cache is populated. Safe to call repeatedly.
 */
export async function syncFromServer(): Promise<void> {
  if (typeof window === "undefined") return
  const generation = cacheGeneration
  try {
    const res = await fetch("/api/requests", { cache: "no-store" })
    if (generation !== cacheGeneration) return
    if (res.status === 401 || res.status === 403) {
      clearRequestCache()
      return
    }
    if (!res.ok) return
    const json = await res.json()
    if (generation !== cacheGeneration) return
    const remote = Array.isArray(json?.data) ? (json.data as EngineRequest[]) : []

    // Merge strategy: server is authoritative for everything it knows about,
    // EXCEPT records that are still pending a push — those may be newer than
    // what the server has (e.g. an assignment just made, push not yet complete).
    // For pending records: use the local (newer) version instead of the server version.
    const merged = remote.map((serverRecord) => {
      const pending = pendingPushes.get(serverRecord.id)
      // If local has a pending push for this id, prefer the local version
      // (it has the latest field changes like assignedToId/Name/Email).
      return pending ?? serverRecord
    })
    const remoteIds = new Set(remote.map((r) => r.id))
    for (const id of pendingPushes.keys()) {
      if (!remoteIds.has(id)) pendingPushes.delete(id)
    }
    if (JSON.stringify(merged) !== JSON.stringify(readAll())) {
      writeAll(merged)
    }
  } catch {
    // Network errors leave the cache untouched.
  }
}

// â"€â"€â"€ Public API â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€

function newClientRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function newRequest<T extends Record<string, unknown>>(
  module: RequestModule | string,
  payload: T,
  meta: SubmitMeta,
  status: "new" | "draft",
  clientRequestId = newClientRequestId(),
): EngineRequest<T> {
  const now = new Date().toISOString()
  const company = getRequestCompany(module, meta.requesterEmail)

  return {
    id: `PENDING-${clientRequestId}`,
    clientRequestId,
    module,
    title:          meta.title,
    status,
    requesterId:    meta.requesterId    ?? "USR-UNKNOWN",
    requesterName:  meta.requesterName  ?? "Unknown User",
    requesterEmail: meta.requesterEmail ?? "",
    ...(company && { companyId: company.id, companyName: company.name }),
    payload,
    statusHistory: [
      {
        status,
        changedBy: meta.requesterId ?? "USR-CURRENT",
        changedAt: now,
        comment:   status === "new" ? "Submitted" : undefined,
      },
    ],
    commentHistory: [],
    adminCc: [],
    createdAt: now,
    updatedAt: now,
  }
}

function announceSubmission(saved: EngineRequest): void {
  cacheAuthorizedRequest(saved)
  if (typeof window !== "undefined") {
    const notice = { requestId: saved.id, title: saved.title }
    try {
      window.sessionStorage.setItem("company-portal:request-submission-success", JSON.stringify(notice))
    } catch {}
    window.dispatchEvent(new CustomEvent("company-portal:request-submitted", { detail: notice }))
  }
}

export async function submitRequest<T extends Record<string, unknown>>(
  module: RequestModule | string,
  payload: T,
  meta: SubmitMeta,
): Promise<EngineRequest<T>> {
  const saved = await createOnServer(newRequest(module, payload, meta, "new"))
  announceSubmission(saved)
  return saved
}

export interface DocumentSubmissionAttempt {
  clientRequestId?: string
  prepared?: EngineRequest
  inFlight?: Promise<EngineRequest>
}

export function submitRequestWithDocuments(
  module: RequestModule,
  meta: SubmitMeta,
  attempt: DocumentSubmissionAttempt,
  upload: (requestId: string) => Promise<Record<string, unknown>>,
  draftPayload: Record<string, unknown> = {},
): Promise<EngineRequest> {
  attempt.inFlight ??= saveRequestWithDocuments(module, meta, attempt, upload, draftPayload).finally(() => {
    attempt.inFlight = undefined
  })
  return attempt.inFlight
}

async function saveRequestWithDocuments(
  module: RequestModule,
  meta: SubmitMeta,
  attempt: DocumentSubmissionAttempt,
  upload: (requestId: string) => Promise<Record<string, unknown>>,
  draftPayload: Record<string, unknown>,
): Promise<EngineRequest> {
  const generation = cacheGeneration
  const clientRequestId = attempt.clientRequestId ??= newClientRequestId()
  const draft = await createOnServer(newRequest(module, draftPayload, meta, "draft", clientRequestId))
  // The original submission can succeed even if its response was lost.
  if (draft.status !== "draft") {
    announceSubmission(draft)
    return draft
  }

  if (attempt.prepared?.id !== draft.id) {
    try {
      attempt.prepared = { ...draft, payload: await upload(draft.id), status: "new" }
    } catch (error) {
      // A retry with different files gets its own draft so no partial uploads
      // from this attempt become visible on the submitted request.
      attempt.clientRequestId = undefined
      throw error
    }
  }

  if (generation !== cacheGeneration) throw new Error("Your portal session changed. Please try again.")
  const response = await fetch("/api/requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request: attempt.prepared }),
  })
  const body = await response.json().catch(() => null)
  if (generation !== cacheGeneration) throw new Error("Your portal session changed. Please try again.")
  if (!response.ok || !body?.request) {
    if (response.status >= 400 && response.status < 500) {
      attempt.clientRequestId = undefined
      attempt.prepared = undefined
    }
    throw new Error(body?.error ?? "Could not submit the request. Please try again.")
  }

  const saved = body.request as EngineRequest
  announceSubmission(saved)
  return saved
}

/**
 * updateRequest
 * Updates an existing request's payload and metadata.
 * Returns the updated request, or null if the ID was not found.
 */
export function updateRequest<T extends Record<string, unknown>>(
  id: string,
  payload: T,
  meta: Partial<SubmitMeta>,
  sync = true,
): EngineRequest<T> | null {
  const requests = readAll()
  const index = requests.findIndex((r) => r.id === id)
  if (index === -1) return null

  const now = new Date().toISOString()
  const request = requests[index]

  const updated: EngineRequest<T> = {
    ...request,
    title: meta.title ?? request.title,
    payload,
    updatedAt: now,
  } as EngineRequest<T>

  requests[index] = updated
  markPending(updated)
  writeAll(requests)
  if (sync) void pushToServer(updated)

  try {
    logAuditEvent({
      actor: meta.requesterName ?? "Unknown",
      actorEmail: meta.requesterEmail ?? "",
      action: "request_edited",
      targetId: id,
      targetTitle: meta.title ?? updated.title,
      module: updated.module,
      details: "Request fields updated",
    })
  } catch {}

  return updated
}

/**
 * saveDraft
 * Saves an incomplete request as "draft" â€" does not trigger the approval flow.
 */
export function saveDraft<T extends Record<string, unknown>>(
  module: RequestModule | string,
  payload: T,
  meta: SubmitMeta
): EngineRequest<T> {
  const id  = generateId(module)
  const now = new Date().toISOString()
  const company = getRequestCompany(module, meta.requesterEmail)

  const request: EngineRequest<T> = {
    id,
    module,
    title:          meta.title || "(Untitled draft)",
    status:         "draft",
    requesterId:    meta.requesterId    ?? "USR-UNKNOWN",
    requesterName:  meta.requesterName  ?? "Unknown User",
    requesterEmail: meta.requesterEmail ?? "",
    ...(company && { companyId: company.id, companyName: company.name }),
    payload,
    statusHistory: [
      {
        status:    "draft",
        changedBy: meta.requesterId ?? "USR-CURRENT",
        changedAt: now,
      },
    ],
    commentHistory: [],
    adminCc: [],
    createdAt: now,
    updatedAt: now,
  }

  markPending(request)
  writeAll([...readAll(), request])
  pushToServer(request)
  return request
}

/**
 * updateStatus
 * Records a status transition on an existing request.
 * Returns the updated request, or null if the ID was not found.
 */
export async function updateStatus(
  id: string,
  status: RequestStatus,
  changedBy: string,
  comment?: string
): Promise<EngineRequest | null> {
  // Browser state can be stale when another user approves a request. Check
  // the authoritative record before changing local state or sending any email.
  if (typeof window !== "undefined" && status === "awaiting_approval") {
    try {
      const response = await fetch(`/api/requests?id=${encodeURIComponent(id)}`, { cache: "no-store" })
      if (response.ok) {
        const json = await response.json()
        if (json?.request && hasRecordedApproval(json.request as EngineRequest)) {
          throw new Error("This request has already been approved and cannot return to Awaiting Approval.")
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("already been approved")) throw error
      // A network problem does not bypass the local/server guards below.
    }
  }
  const requests = readAll()
  const index    = requests.findIndex((r) => r.id === id)
  if (index === -1) return null

  const now     = new Date().toISOString()
  const previousStatus = requests[index].status
  if (status === "awaiting_approval" && !requiresManagerApproval(requests[index])) {
    throw new Error("This request does not require manager approval. Move it to In Progress instead.")
  }
  if (status === "awaiting_approval" && hasRecordedApproval(requests[index])) {
    throw new Error("This request was already approved and cannot return to Awaiting Approval.")
  }
  const updated = {
    ...requests[index],
    status,
    updatedAt: now,
    statusHistory: [
      ...requests[index].statusHistory,
      { status, changedBy, changedAt: now, comment },
    ],
  }

  requests[index] = updated
  markPending(updated)
  writeAll(requests)
  const synced = await pushToServer(updated)
  if (!synced) {
    throw new Error("Status update was not accepted by the server. No notification was sent.")
  }

  void import("./emailService").then(({ simulateStatusChangeEmail }) => {
    simulateStatusChangeEmail(updated, previousStatus, status)
  }).catch(() => {
    // Email simulation is best-effort in local dev.
  })

  // Travel: when a request moves to "in_progress" and had "I need an HR
  // Letter" checked, auto-create the linked HR Travel Letter request. Mirrors
  // the same auto-creation that runs when the manager approves via the email
  // link — an admin can also flip the status manually from the dropdown.
  if (
    typeof window !== "undefined" &&
    updated.module === "travel" &&
    status === "in_progress" &&
    previousStatus !== "in_progress" &&
    (updated.payload as any)?.needsHrLetter
  ) {
    void fetch(`/api/requests/${encodeURIComponent(id)}/create-hr-letter`, {
      method: "POST",
    }).catch(() => {
      // Best-effort — the email-approval path covers the production case.
    })
  }

  // Purchase, Shipping, Travel, and Reimbursement Approval workflow: when a
  // request enters "Awaiting Approval", fire the special approval email to
  // the selected Direct Manager with one-click Approve / Reject buttons.
  if (
    typeof window !== "undefined" &&
    requiresManagerApproval(updated) &&
    status === "awaiting_approval" &&
    previousStatus !== "awaiting_approval"
  ) {
    const approvalResponse = await fetch(`/api/requests/${encodeURIComponent(id)}/send-approval-email`, {
      method: "POST",
    })
    if (!approvalResponse.ok) {
      const body = await approvalResponse.json().catch(() => null)
      throw new Error(body?.error ?? `Approval email failed (${approvalResponse.status})`)
    }
  }

  return getRequestById(id) ?? updated
}

/**
 * assignRequest
 * Sets (or clears) the assignee on an existing request. Pass `null` for
 * assignee to clear the assignment. Returns the updated request, or null if
 * the ID was not found.
 */
export async function assignRequest(
  id: string,
  assignee: { id: string; name: string; email: string } | null,
): Promise<EngineRequest | null> {
  const requests = readAll()
  const index = requests.findIndex((r) => r.id === id)
  if (index === -1) return null

  const updated: EngineRequest = {
    ...requests[index],
    assignedToId: assignee?.id ?? null,
    assignedToName: assignee?.name ?? null,
    assignedToEmail: assignee?.email ?? null,
    updatedAt: new Date().toISOString(),
  }

  requests[index] = updated
  markPending(updated)
  writeAll(requests)
  await pushToServer(updated)  // await so server is updated before UI confirms

  try {
    logAuditEvent({
      actor: assignee?.name ?? "System",
      actorEmail: assignee?.email ?? "",
      action: "request_assigned",
      targetId: id,
      targetTitle: updated.title,
      module: updated.module,
      details: assignee
        ? `Assigned to ${assignee.name}`
        : "Assignment cleared",
    })
  } catch {}

  return updated
}

/**
 * recordCommentActivity
 * Records a comment addition on an existing request's activity timeline.
 * Returns the updated request, or null if the ID was not found.
 */
export function recordCommentActivity(
  id: string,
  changedBy: string
): EngineRequest | null {
  const requests = readAll()
  const index    = requests.findIndex((r) => r.id === id)
  if (index === -1) return null

  const now     = new Date().toISOString()
  const commentId = `CMT-${Date.now()}`

  const updated = {
    ...requests[index],
    updatedAt: now,
    commentHistory: [
      ...(requests[index].commentHistory || []),
      { id: commentId, action: 'comment_added' as const, changedBy, changedAt: now },
    ],
  }

  requests[index] = updated
  markPending(updated)
  writeAll(requests)
  pushToServer(updated)

  return updated
}

/**
 * updateAdminCc
 * Replaces the admin-managed CC list on a request.
 */
export function updateAdminCc(
  id: string,
  adminCc: string[],
  actor: { name?: string; email?: string } = {},
): EngineRequest | null {
  const requests = readAll()
  const index = requests.findIndex((r) => r.id === id)
  if (index === -1) return null

  const existingCc = Array.isArray(requests[index].adminCc) ? requests[index].adminCc : []
  const normalizedExisting = new Set(existingCc.map((email) => email.trim().toLowerCase()).filter(Boolean))
  const normalizedNext = new Set(adminCc.map((email) => email.trim().toLowerCase()).filter(Boolean))
  const added = adminCc.filter((email) => !normalizedExisting.has(email.trim().toLowerCase()))
  const removed = existingCc.filter((email) => !normalizedNext.has(email.trim().toLowerCase()))
  const now = new Date().toISOString()
  const storedRecipients = Array.isArray(requests[index].commentCcRecipients)
    ? requests[index].commentCcRecipients
    : []
  const retainedRecipients = storedRecipients.filter((recipient) => normalizedNext.has(recipient.email.trim().toLowerCase()))
  const addedRecipients = added.map((email) => ({
    email: email.trim(),
    addedByName: actor.name || actor.email || "Unknown",
    addedByEmail: actor.email || "",
    addedAt: now,
  }))

  const updated = {
    ...requests[index],
    adminCc,
    commentCcRecipients: [...retainedRecipients, ...addedRecipients],
    updatedAt: now,
  }

  requests[index] = updated
  markPending(updated)
  if (added.length > 0 || removed.length > 0) {
    const changes = [
      added.length > 0 ? `Added: ${added.join(", ")}` : "",
      removed.length > 0 ? `Removed: ${removed.join(", ")}` : "",
    ].filter(Boolean).join(". ")
    writeAll(requests)
    pushToServer(updated, { action: "cc_recipients_updated", details: `CC recipients updated. ${changes}` })
  } else {
    writeAll(requests)
    pushToServer(updated)
  }

  return updated
}

/**
 * getAllCcEmails
 * Returns the merged CC list: payload.ccEmails (from form) + adminCc.
 */
export const AUTO_CC_EMAIL = "ap@si-ware.com"

export function addAutoCcForTravel(ccEmails: string[]): string[] {
  const normalized = (ccEmails ?? []).map((e) => e.toLowerCase().trim())
  const has = normalized.includes(AUTO_CC_EMAIL.toLowerCase())
  return has ? ccEmails : [...(ccEmails ?? []), AUTO_CC_EMAIL]
}

export function getAllCcEmails(request: EngineRequest): string[] {
  const payload = (request.payload ?? {}) as Record<string, any>
  const payloadCc = Array.isArray(payload.ccEmails) ? (payload.ccEmails as string[]) : []
  const adminCc = Array.isArray(request.adminCc) ? request.adminCc : []

  // Direct Manager — included on the Cc list of every email for this
  // request so they stay in the loop on status changes, comments, etc.
  // Shipping stores it as approvers.directManager.email; Purchase / HR
  // store the manager's NAME under payload.directManager.
  const managerEmail: string[] = []
  const shippingManagerEmail = payload?.approvers?.directManager?.email
  if (typeof shippingManagerEmail === "string" && shippingManagerEmail.trim()) {
    managerEmail.push(shippingManagerEmail.trim())
  }
  const otherManagerName = payload?.directManager
  if (typeof otherManagerName === "string" && otherManagerName.trim()) {
    // Resolve via Company Data on the client. The lookup is safe on the
    // server too — getManagerEmail just returns undefined when window is
    // missing, in which case we skip.
    try {
      // Lazy import to avoid pulling client-only code on the server side.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { getManagerEmail } = require("@/lib/companyDataStore") as typeof import("@/lib/companyDataStore")
      const resolved = getManagerEmail(otherManagerName, companyFromEmail(request.requesterEmail))
      if (resolved) managerEmail.push(resolved)
    } catch {
      // server-side fallback — companyDataStore relies on localStorage
      // which doesn't exist on the server. Request emails resolve the manager from the server directory.
    }
  }

  return Array.from(new Set([...payloadCc, ...adminCc, ...managerEmail].filter(Boolean)))
}

/** Returns every request in the store. */
export function getRequests(): EngineRequest[] {
  return readAll()
}

/** Returns requests filtered by module. */
export function getRequestsByModule(module: string): EngineRequest[] {
  return readAll().filter((r) => r.module === module)
}

/** Returns a single request by ID, or undefined if not found. */
export function getRequestById(id: string): EngineRequest | undefined {
  return readAll().find((r) => r.id === id)
}

/**
 * Check if a user (by email) is in the CC list of a request.
 * Compares case-insensitively.
 */
export function isUserInCc(request: EngineRequest, userEmail: string): boolean {
  if (!userEmail) return false
  const ccEmails = getAllCcEmails(request)
  const normalizedUserEmail = userEmail.toLowerCase()
  return ccEmails.some((email) => email.toLowerCase() === normalizedUserEmail)
}

/** Wipes the entire store â€" useful for testing / dev reset. */
export function clearStore(): void {
  clearRequestCache()
}

/**
 * Permanently delete a single request — from localStorage, from the
 * server's data/requests.json, and from comments.json (cascade). Returns
 * true if the local cache changed. The server confirms deletion separately;
 * a failed server response restores the cache and alerts the user.
 */
export function deleteRequestPermanently(id: string): boolean {
  if (typeof window === "undefined") return false
  const requests = readAll()
  const req = requests.find((r) => r.id === id)
  const next = requests.filter((r) => r.id !== id)
  const changed = next.length !== requests.length
  pendingPushes.delete(id)
  if (changed) {
    writeAll(next)
    if (req) {
      try {
        logAuditEvent({
          actor: "System",
          actorEmail: "",
          action: "request_deleted",
          targetId: id,
          targetTitle: req.title,
          module: req.module,
          details: `Request permanently deleted (was ${req.status})`,
        })
      } catch {}
    }
  }
  // The server DELETE creates the recycle-bin snapshot atomically with the
  // live removal. A second client POST can race with a later bin purge.
  void fetch(`/api/requests?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Server rejected deletion (${response.status})`)
    })
    .catch(async (error) => {
      await syncFromServer()
      window.alert(`The request could not be deleted from the server and may reappear. ${error instanceof Error ? error.message : "Please try again."}`)
    })
  return changed
}

/**
 * createHrTravelLetterRequest
 * Auto-creates an HR Travel Letter request when a Travel request has needsHrLetter = true
 * Called when Travel request is approved (status → in_progress)
 */
export async function createHrTravelLetterRequest(
  travelRequest: EngineRequest
): Promise<EngineRequest | null> {
  if (travelRequest.module !== "travel" || travelRequest.payload?.needsHrLetter !== true) return null
  const response = await fetch(`/api/requests/${encodeURIComponent(travelRequest.id)}/create-hr-letter`, { method: "POST" })
  if (!response.ok) throw new Error("Failed to create the linked HR letter")
  await syncFromServer()
  const letterId = getRequestById(travelRequest.id)?.payload?.linkedHrLetterRequestId
  return typeof letterId === "string" ? getRequestById(letterId) ?? null : null
}

const PROD_VERSION = "v1-prod"
const MOCK_VERSION_KEY = "arp_mock_version"

/** Clears any old mock/dev data and marks the store as production-ready. */
export function initializeMockData(): void {
  if (typeof window === "undefined") return
  const storedVersion = localStorage.getItem(MOCK_VERSION_KEY)
  if (storedVersion === PROD_VERSION) return
  // Wipe all previous mock data on first production boot
  localStorage.removeItem("arp_requests")
  localStorage.removeItem("arp_pending_push")
  localStorage.setItem(MOCK_VERSION_KEY, PROD_VERSION)
}

