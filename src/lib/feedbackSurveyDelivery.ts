import { sendFeedbackSurveyEmail } from "@/lib/emailService"
import { feedbackStore } from "@/lib/feedbackStore"
import { portalMailboxes, singleMailbox } from "@/lib/emailAudience"
import { MODULE_REGISTRY } from "@/lib/functionRegistry"
import { loadSettingsServer } from "@/lib/settingsServer"

type FeedbackEligibleRequest = {
  id: string
  module: string
  status: string
  requesterEmail?: string | null
  requesterName?: string | null
  title?: string | null
}

export type FeedbackSurveyDeliveryResult =
  | { outcome: "sent"; retried: boolean }
  | { outcome: "skipped"; reason: "not_completed" | "missing_requester_email" | "invalid_recipient" | "unknown_module" | "surveys_disabled" | "already_sent" }
  | { outcome: "failed"; error: string }

const inFlight = new Map<string, Promise<FeedbackSurveyDeliveryResult>>()

/** Completion, manual sends and retries can arrive together. */
export async function deliverFeedbackSurveyForRequest(
  request: FeedbackEligibleRequest,
): Promise<FeedbackSurveyDeliveryResult> {
  const current = inFlight.get(request.id)
  if (current) return current
  const delivery = deliverSurvey(request).finally(() => inFlight.delete(request.id))
  inFlight.set(request.id, delivery)
  return delivery
}

async function deliverSurvey(request: FeedbackEligibleRequest): Promise<FeedbackSurveyDeliveryResult> {
  if (request.status !== "completed" && request.status !== "delivered") {
    return { outcome: "skipped", reason: "not_completed" }
  }
  if (!request.requesterEmail) {
    return { outcome: "skipped", reason: "missing_requester_email" }
  }

  const functionId = MODULE_REGISTRY[request.module]?.owner
  if (!functionId) return { outcome: "skipped", reason: "unknown_module" }
  const email = singleMailbox(request.requesterEmail)
  if (!email || !portalMailboxes(functionId).isPersonal(email)) return { outcome: "skipped", reason: "invalid_recipient" }
  const surveySettings = loadSettingsServer().feedbackSurveysByFunction?.[functionId]
  if (!surveySettings?.enabled) {
    console.log(`[feedback] Surveys disabled for ${functionId}; skipping ${request.id}`)
    return { outcome: "skipped", reason: "surveys_disabled" }
  }

  const pendingSurvey = feedbackStore.findPendingForRequest(request.id)
  if (pendingSurvey?.status === "sent" || feedbackStore.findCompletedForRequest(request.id)) {
    console.log(`[feedback] Skipping survey for ${request.id}; it was already sent or completed`)
    return { outcome: "skipped", reason: "already_sent" }
  }

  const sameRecipient = pendingSurvey && singleMailbox(pendingSurvey.requesterEmail) === email && pendingSurvey.module === request.module
  const survey = sameRecipient ? pendingSurvey : feedbackStore.createSurvey({
    requestId: request.id,
    requesterEmail: email,
    requesterName: request.requesterName || "Unknown User",
    requestTitle: request.title || request.id,
    module: request.module,
  }, pendingSurvey?.id)

  try {
    await sendFeedbackSurveyEmail({
      surveyId: survey.id,
      requesterName: survey.requesterName,
      requesterEmail: survey.requesterEmail,
      requestId: survey.requestId,
      requestTitle: survey.requestTitle,
      module: survey.module,
      customSubject: surveySettings.subject || undefined,
      customBody: surveySettings.body || undefined,
    })
    feedbackStore.markSent(survey.id)
    console.log(`[feedback] Survey emailed for request ${request.id}`)
    return { outcome: "sent", retried: Boolean(pendingSurvey) }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown email delivery error"
    console.error(`[feedback] Survey delivery failed for ${request.id}:`, message)
    return { outcome: "failed", error: "Feedback email delivery failed; the survey remains queued for retry." }
  }
}
