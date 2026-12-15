import { requestStore } from "@/lib/requestStore"
import { functionForModule, isRequestVisibleToViewer } from "@/lib/functionRegistry"
import { hasStartedApproval } from "@/lib/approvalRules"
import { canModifyVisibleRequestAttachments, isDocumentDraft } from "@/lib/requestWritePolicy"
import { getCompanyFromEmail, getRequestCompany } from "@/lib/userCompany"
import { scopeRequestsByModuleAccess, type UserWithModuleAccess } from "@/lib/access"
import type { EngineRequest } from "@/services/engineService"

type Viewer = {
  id?: string | null
  role?: string | null
  email?: string | null
  name?: string | null
  permissions?: string[]
  readModules?: string[]
  readAllModules?: string[]
}

function classifyCompany(request: EngineRequest): EngineRequest {
  const company = getRequestCompany(request.module, request.requesterEmail)
  return {
    ...request,
    companyId: company?.id,
    companyName: company?.name,
  }
}

export function companyScopedRequests(viewer: Viewer, requests: EngineRequest[]) {
  const userWithModules: UserWithModuleAccess = {
    id: viewer.id ?? undefined,
    email: viewer.email ?? undefined,
    name: viewer.name ?? undefined,
    role: viewer.role ?? undefined,
    readModules: viewer.readModules as UserWithModuleAccess["readModules"],
    readAllModules: viewer.readAllModules as UserWithModuleAccess["readAllModules"],
  }
  const isBuchiViewer = viewer.role?.toLowerCase().includes("buchi")
    || getCompanyFromEmail(viewer.email)?.id === "buchi"
  const classified = requests.map(classifyCompany)
  return isBuchiViewer
    ? scopeRequestsByModuleAccess(classified, userWithModules, viewer)
    : classified
}

/** Shared request scope for listings, search, and request subresources. */
export function visibleRequests(viewer: Viewer, requests: EngineRequest[], includeOwnDocumentDraft = false) {
  const viewerEmail = viewer.email?.trim().toLowerCase()
  return companyScopedRequests(viewer, requests).filter(request => {
    if (isDocumentDraft(request)) {
      return includeOwnDocumentDraft && Boolean(viewerEmail && viewerEmail === request.requesterEmail?.trim().toLowerCase())
    }
    return isRequestVisibleToViewer({
      moduleId: request.module,
      role: viewer.role,
      permissions: viewer.permissions ?? [],
      readAllModules: viewer.readAllModules ?? [],
      viewerEmail: viewer.email,
      requesterEmail: request.requesterEmail,
      ccEmails: [
        ...(Array.isArray(request.payload?.ccEmails) ? request.payload.ccEmails.filter(email => typeof email === "string") : []),
        ...(Array.isArray(request.adminCc) ? request.adminCc : []),
      ],
    })
  })
}

export function getVisibleRequestIds(viewer: Viewer): Set<string> {
  return new Set(visibleRequests(viewer, requestStore.getAll()).map(request => request.id))
}

/** Server-side gate for request subresources such as attachments. */
export function canAccessRequest(viewer: Viewer, requestId: string): boolean {
  const request = requestStore.get(requestId)
  return Boolean(request && visibleRequests(viewer, [request], true).length)
}

export function canModifyRequestAttachments(viewer: Viewer, requestId: string, uploadedBy?: string): boolean {
  const request = requestStore.get(requestId)
  if (!request || !visibleRequests(viewer, [request], true).length) return false
  if (functionForModule(request.module) === "finance" && hasStartedApproval(request)) return false
  return canModifyVisibleRequestAttachments(request, viewer, uploadedBy)
}
