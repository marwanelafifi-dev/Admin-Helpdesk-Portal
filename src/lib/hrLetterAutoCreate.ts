import { notifyRequestSubmission } from "@/lib/requestSubmissionNotification"
import { requestStore } from "@/lib/requestStore"
import { loadSettingsServer } from "@/lib/settingsServer"
import type { EngineRequest } from "@/services/engineService"

/**
 * Auto-creates an HR Travel Letter request from an approved Travel request
 * that had "I need an HR Letter for this business trip" checked.
 *
 * Idempotent: if the Travel request already has a linkedHrLetterRequestId,
 * this is a no-op — a Travel request can only spawn one HR Letter.
 */
export async function autoCreateHrLetterFromTravel(travelId: string, legacyLetterId?: string) {
  if (!loadSettingsServer().supportFunctionAvailability.people.enabled) return
  const result = requestStore.createHrTravelLetter(travelId, buildHrTravelLetter, legacyLetterId)
  if (result?.created) {
    try {
      await notifyRequestSubmission(result.letter)
    } catch (error) {
      console.error("Failed to notify People Team about the linked HR letter", result.letter.id, error)
    }
  }
  return result
}

export function buildHrTravelLetter(request: EngineRequest): EngineRequest {
  const payload = request.payload
  const now = new Date().toISOString()

  const hrLetterPayload = {
    linkedTravelRequestId: request.id,
    travelRequestCreatedAt: request.createdAt,
    travelRequestUpdatedAt: request.updatedAt,

    travelPurpose: payload.purposeOfTrip || "",
    destination: payload.destination || "",
    travelDateFrom: payload.dateFrom || "",
    travelDateTo: payload.dateTo || "",
    costCenter: payload.costCenter || "",
    directManagerName: payload.authorizedManager || "",

    passportAttachment: payload.passport || null,
    invitationLetterAttachment: payload.invitationLetter || null,
    letterPreparedBy: null,
    letterApprovedBy: null,
    letterContent: "",
    specialNotes: "",

    ccEmails: payload.ccEmails || [],
    attachments: [],
  }

  return {
    // requestStore.create() issues the shared HR-LTR-YYYY-MM-#### sequence.
    // This placeholder is never persisted.
    id: "PENDING-HRLTR",
    module: "hr_travel_letter",
    title: `HR Letter - ${request.title}`,
    status: "new",
    requesterId: request.requesterId,
    requesterName: request.requesterName,
    requesterEmail: request.requesterEmail,
    companyId: request.companyId,
    companyName: request.companyName,
    payload: hrLetterPayload,
    statusHistory: [
      { status: "new", changedBy: "System", changedAt: now, comment: "Auto-created from Travel request approval" },
    ],
    commentHistory: [],
    adminCc: [],
    createdAt: now,
    updatedAt: now,
  }
}
