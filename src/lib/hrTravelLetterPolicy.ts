import type { EngineRequest } from "@/services/engineService"

export function canCreateHrTravelLetter(travel: Pick<EngineRequest, "module" | "status" | "payload">): boolean {
  return travel.module === "travel" && (travel.status === "in_progress" || travel.status === "completed") &&
    travel.payload?.needsHrLetter === true
}

export const travelLetterDocuments = {
  passport: { travel: "passport", letter: "passportAttachment" },
  invitation: { travel: "invitationLetter", letter: "invitationLetterAttachment" },
} as const

export type TravelLetterDocument = keyof typeof travelLetterDocuments

export function linkedTravelLetterDocument(travel: EngineRequest, letter: EngineRequest, document: TravelLetterDocument) {
  if (letter.module !== "hr_travel_letter" || travel.module !== "travel" ||
      !travel.requesterEmail || travel.requesterEmail.trim().toLowerCase() !== letter.requesterEmail?.trim().toLowerCase() ||
      travel.payload.linkedHrLetterRequestId !== letter.id || letter.payload.linkedTravelRequestId !== travel.id) return null

  const fields = travelLetterDocuments[document]
  const source = travel.payload[fields.travel] as { id?: unknown; name?: unknown; url?: unknown } | null | undefined
  const shared = letter.payload[fields.letter] as { id?: unknown; url?: unknown } | null | undefined
  if (!source || !shared || typeof source.id !== "string" || !source.id || source.id !== shared.id) return null
  return source
}
