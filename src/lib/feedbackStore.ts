import fs from "fs"
import path from "path"
import crypto from "crypto"
import { functionForModule, type FunctionId } from "@/lib/functionRegistry"
import { fileRevision } from "@/lib/fileRevision"

export interface StoredFeedbackSurvey {
  id: string
  requestId: string
  requesterEmail: string
  requesterName: string
  requestTitle: string
  module: string
  status: "pending" | "sent" | "completed"
  rating?: number
  comment?: string
  sentAt?: string
  completedAt?: string
  createdAt: string
  /** Individual request feedback (default) or one response covering a set of requests. */
  feedbackScope?: "request" | "overall"
  /** Request IDs covered by an overall-satisfaction response. */
  coveredRequestIds?: string[]
  /** Owning support function for an overall-satisfaction response. */
  functionId?: FunctionId
}

interface FeedbackData {
  surveys: StoredFeedbackSurvey[]   // pending / sent
  responses: StoredFeedbackSurvey[] // completed
}

const STORE_PATH = path.join(process.cwd(), "data", "feedback.json")

function readFromDisk(): FeedbackData {
  try {
    const dir = path.dirname(STORE_PATH)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    if (!fs.existsSync(STORE_PATH)) return { surveys: [], responses: [] }
    const raw = fs.readFileSync(STORE_PATH, "utf-8")
    const parsed = JSON.parse(raw)
    return {
      surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
      responses: Array.isArray(parsed.responses) ? parsed.responses : [],
    }
  } catch {
    return { surveys: [], responses: [] }
  }
}

function writeToDisk(data: FeedbackData) {
  try {
    const dir = path.dirname(STORE_PATH)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8")
  } catch (err) {
    console.error("[FeedbackStore] Failed to persist feedback:", err)
  }
}

class FeedbackStoreManager {
  private snapshot: FeedbackData = { surveys: [], responses: [] }
  private revision: string | undefined

  private get data(): FeedbackData {
    const revision = fileRevision(STORE_PATH)
    if (revision !== this.revision) this.data = readFromDisk()
    return this.snapshot
  }

  private set data(data: FeedbackData) {
    this.snapshot = data
    this.revision = fileRevision(STORE_PATH)
  }

  constructor() {
    this.data = readFromDisk()
    console.log(`[FeedbackStore] Loaded ${this.data.surveys.length} pending survey(s), ${this.data.responses.length} response(s) from disk`)
  }

  /** Create a pending survey for a request and persist it. */
  createSurvey(input: Omit<StoredFeedbackSurvey, "id" | "status" | "createdAt">, replacePendingId?: string): StoredFeedbackSurvey {
    const survey: StoredFeedbackSurvey = {
      ...input,
      // This id is used as the bearer token in a public feedback link.
      id: `FB-${crypto.randomUUID()}`,
      status: "pending",
      createdAt: new Date().toISOString(),
    }
    if (replacePendingId) {
      this.data.surveys = this.data.surveys.filter(old =>
        old.id !== replacePendingId || old.status !== "pending" || old.requestId !== input.requestId)
    }
    this.data.surveys.push(survey)
    writeToDisk(this.data)
    return survey
  }

  /** Mark a survey as sent (after email send). */
  markSent(id: string): boolean {
    const survey = this.data.surveys.find((s) => s.id === id)
    if (!survey) return false
    survey.status = "sent"
    survey.sentAt = new Date().toISOString()
    writeToDisk(this.data)
    return true
  }

  /** Look up a survey by id — accessible to the public survey page. */
  findSurvey(id: string): StoredFeedbackSurvey | null {
    return this.data.surveys.find((s) => s.id === id)
        ?? this.data.responses.find((r) => r.id === id)
        ?? null
  }

  /** Submit a response: move survey from surveys[] to responses[]. */
  submitResponse(id: string, rating: number, comment: string): StoredFeedbackSurvey | null {
    const idx = this.data.surveys.findIndex((s) => s.id === id)
    if (idx === -1) {
      // Already-completed survey can't be resubmitted
      return null
    }
    const survey = this.data.surveys[idx]
    // Protect stale email links even if a caller skipped the route-level
    // guard: an overall response finalizes every request it covers.
    if (this.findCompletedForRequest(survey.requestId)) return null
    const response: StoredFeedbackSurvey = {
      ...survey,
      rating,
      comment,
      status: "completed",
      completedAt: new Date().toISOString(),
    }
    this.data.surveys.splice(idx, 1)
    this.data.responses.push(response)
    writeToDisk(this.data)
    return response
  }

  /** All completed responses — used by Feedback & Reports. */
  getResponses(): StoredFeedbackSurvey[] {
    return [...this.data.responses]
  }

  /** Return the completed response that already covers a request. */
  findCompletedForRequest(requestId: string): StoredFeedbackSurvey | null {
    return this.data.responses.find((response) =>
      response.requestId === requestId
      || (response.feedbackScope === "overall" && response.coveredRequestIds?.includes(requestId)),
    ) ?? null
  }

  /**
   * Store one overall-satisfaction response for a group of completed requests.
   * It deliberately remains one reportable response rather than cloning the
   * same rating onto every request in the group.
   */
  createOverallResponse(input: {
    requesterEmail: string
    requesterName: string
    functionId: FunctionId
    coveredRequestIds: string[]
    rating: number
    comment: string
  }): StoredFeedbackSurvey {
    const id = `FB-${crypto.randomUUID()}`
    const completedAt = new Date().toISOString()
    const response: StoredFeedbackSurvey = {
      id,
      requestId: `OVERALL-${id}`,
      requesterEmail: input.requesterEmail,
      requesterName: input.requesterName,
      requestTitle: `Overall satisfaction feedback (${input.coveredRequestIds.length} completed request${input.coveredRequestIds.length === 1 ? "" : "s"})`,
      module: "overall",
      status: "completed",
      rating: input.rating,
      comment: input.comment,
      completedAt,
      createdAt: completedAt,
      feedbackScope: "overall",
      coveredRequestIds: [...input.coveredRequestIds],
      functionId: input.functionId,
    }
    this.data.responses.push(response)
    writeToDisk(this.data)
    return response
  }

  /**
   * Does any survey (pending, sent, or completed) already exist for this request?
   * Used to enforce "one survey email per request" — status changes that re-enter
   * the completed state must not re-trigger a survey email.
   */
  hasSurveyForRequest(requestId: string): boolean {
    return this.data.surveys.some((s) => s.requestId === requestId)
        || Boolean(this.findCompletedForRequest(requestId))
  }

  /** Find an open (not yet completed) survey for a given request, if any. */
  findPendingForRequest(requestId: string): StoredFeedbackSurvey | null {
    return this.data.surveys.find((s) => s.requestId === requestId) ?? null
  }

  /** Clear everything — for Admin Database wipe operations. */
  clearAll(): void {
    this.data = { surveys: [], responses: [] }
    writeToDisk(this.data)
  }

  /** Clear only the feedback belonging to one support function. */
  clearByFunction(functionId: FunctionId): { surveys: number; responses: number } {
    const before = { surveys: this.data.surveys.length, responses: this.data.responses.length }
    this.data = {
      surveys: this.data.surveys.filter((survey) => functionForModule(survey.module) !== functionId),
      responses: this.data.responses.filter((response) =>
        response.feedbackScope === "overall"
          ? response.functionId !== functionId
          : functionForModule(response.module) !== functionId,
      ),
    }
    writeToDisk(this.data)
    return {
      surveys: before.surveys - this.data.surveys.length,
      responses: before.responses - this.data.responses.length,
    }
  }
}

// Singleton across hot-reloads in dev and across requests in prod
declare global {
  // eslint-disable-next-line no-var
  var __feedbackStore: FeedbackStoreManager | undefined
}

export const feedbackStore: FeedbackStoreManager =
  globalThis.__feedbackStore ?? (globalThis.__feedbackStore = new FeedbackStoreManager())
