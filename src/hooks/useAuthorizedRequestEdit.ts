"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { hasPermission } from "@/lib/access"
import { hasStartedApproval } from "@/lib/approvalRules"
import { functionForModule } from "@/lib/functionRegistry"
import { fetchAuthorizedRequest, type EngineRequest } from "@/services/engineService"

type EditResult =
  | { status: "new"; request: null }
  | { status: "loading"; request: null }
  | { status: "error"; request: null; message: string }
  | { status: "ready"; request: EngineRequest }

export function useAuthorizedRequestEdit(id: string | null, module: string): EditResult {
  const { data: session, status: sessionStatus } = useSession()
  const user = session?.user
  const userId = sessionStatus === "authenticated" ? user?.id : undefined
  const key = id && userId ? JSON.stringify([id, module, userId]) : null
  const [result, setResult] = useState<{ key: string; value: EditResult }>()

  useEffect(() => {
    if (!id || !key) return
    const controller = new AbortController()
    void fetchAuthorizedRequest(id, controller.signal).then(request => {
      if (request.module !== module) throw new Error("This request does not belong to this form.")
      if (!controller.signal.aborted) setResult({ key, value: { status: "ready", request } })
    }).catch(error => {
      if (controller.signal.aborted) return
      const message = error instanceof Error ? error.message : "Could not load the request."
      setResult({ key, value: { status: "error", request: null, message } })
    })
    return () => controller.abort()
  }, [id, key, module])

  if (id === null) return { status: "new", request: null }
  if (sessionStatus === "loading") return { status: "loading", request: null }
  if (!userId) return { status: "error", request: null, message: "Sign in to edit this request." }
  if (!id) return { status: "error", request: null, message: "Request not found." }
  if (result?.key !== key) return { status: "loading", request: null }
  if (result.value.status === "ready") {
    const request = result.value.request
    const email = user?.email?.trim().toLowerCase()
    const ownsDraft = request.status === "draft" && email && email === request.requesterEmail?.trim().toLowerCase()
    if (user?.role !== "Full Access" && !hasPermission(user?.permissions, "edit_request") && !ownsDraft) {
      return { status: "error", request: null, message: "You do not have permission to edit this request." }
    }
    if (functionForModule(module) === "finance" && hasStartedApproval(request)) {
      return { status: "error", request: null, message: "Finance request details are locked after approval starts." }
    }
  }
  return result.value
}
