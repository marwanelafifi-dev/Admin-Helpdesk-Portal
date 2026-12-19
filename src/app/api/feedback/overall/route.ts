import { NextRequest, NextResponse } from "next/server"
import type { Session } from "next-auth"
import { auth } from "@/auth"
import { feedbackStore } from "@/lib/feedbackStore"
import { requestStore } from "@/lib/requestStore"
import { FUNCTION_IDS, MODULE_REGISTRY, type FunctionId } from "@/lib/functionRegistry"
import { loadSettingsServer } from "@/lib/settingsServer"
import { visibleRequests } from "@/lib/requestAccess"
import type { EngineRequest } from "@/services/engineService"

export const runtime = "nodejs"

function isFunctionId(value: unknown): value is FunctionId {
  return FUNCTION_IDS.includes(value as FunctionId)
}

function unratedRequests(
  requests: EngineRequest[],
  user: Session["user"],
  requesterEmail: string,
  functionId?: FunctionId,
) {
  const rated = new Set(feedbackStore.getResponses().flatMap(response =>
    response.feedbackScope === "overall" ? response.coveredRequestIds ?? [] : [response.requestId],
  ))
  return visibleRequests(user, requests.filter(request =>
    (request.status === "completed" || request.status === "delivered")
    && ((user.id && request.requesterId === user.id) || request.requesterEmail?.trim().toLowerCase() === requesterEmail)
    && (!functionId || MODULE_REGISTRY[request.module]?.owner === functionId)
    && !rated.has(request.id)
  ))
}

/** List the caller's requests that can be rated together in this support function. */
export async function GET(req: NextRequest) {
  const session = await auth()
  const email = session?.user?.email?.trim().toLowerCase()
  if (!session?.user || !email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const functionId = new URL(req.url).searchParams.get("function")
  if (!isFunctionId(functionId)) return NextResponse.json({ error: "Invalid function." }, { status: 400 })
  const enabled = loadSettingsServer().feedbackSurveysByFunction[functionId].enabled
  const requests = enabled
    ? unratedRequests(requestStore.getAll(), session.user, email, functionId)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map(({ id, title, module }) => ({ id, title, module }))
    : []
  return NextResponse.json({ requests })
}

/** Submit one satisfaction response that covers the caller's completed requests. */
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null) as { function?: unknown; requestIds?: unknown; rating?: unknown; comment?: unknown } | null
  const scope = isFunctionId(body?.function) ? body.function : undefined
  const rating = Number(body?.rating)
  const requestIds = Array.from(new Set(
    Array.isArray(body?.requestIds)
      ? body.requestIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean)
      : [],
  ))
  const comment = typeof body?.comment === "string" ? body.comment.trim().slice(0, 4_000) : ""

  if (!Number.isInteger(rating) || rating < 1 || rating > 5
    || (body?.function !== undefined && !scope)
    || requestIds.length === 0 || (!scope && requestIds.length > 200)) {
    return NextResponse.json({ error: "Invalid overall feedback submission." }, { status: 400 })
  }

  const requesterEmail = session.user.email.trim().toLowerCase()
  const requested = new Set(requestIds)
  const candidates = requestStore.getAll().filter(request => requested.has(request.id))
  const requests = unratedRequests(candidates, session.user, requesterEmail, scope)

  if (requests.length === 0) {
    return NextResponse.json({ error: "There are no completed requests awaiting overall feedback." }, { status: 409 })
  }

  const functionId = MODULE_REGISTRY[requests[0].module]?.owner
  if (!functionId || requests.some(request => MODULE_REGISTRY[request.module]?.owner !== functionId)) {
    return NextResponse.json({ error: "Overall feedback must cover requests from one support function." }, { status: 400 })
  }
  if (!loadSettingsServer().feedbackSurveysByFunction[functionId].enabled) {
    return NextResponse.json({ error: "Feedback surveys are disabled for this function." }, { status: 403 })
  }

  const response = feedbackStore.createOverallResponse({
    requesterEmail,
    requesterName: session.user.name?.trim() || requests[0].requesterName || "Unknown User",
    functionId,
    coveredRequestIds: requests.map((request) => request.id),
    rating,
    comment,
  })

  return NextResponse.json({ response, coveredRequestIds: response.coveredRequestIds })
}
