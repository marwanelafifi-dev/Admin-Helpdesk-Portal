"use client"

import { useEffect, useMemo, useRef, useCallback, useState } from "react"
import Link from "next/link"
import { Search, ChevronUp, ChevronDown, ChevronsUpDown, MessageCircle, Star, X, ArrowRight } from "lucide-react"
import { useSession } from "next-auth/react"
import { Input } from "@/components/ui/input"
import { Card, CardHeader } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { InlineStatusSelect } from "@/components/ui/InlineStatusSelect"
import { changeRequestStatus, getRequests, initializeMockData, type EngineRequest } from "@/services/engineService"
import { RequestCcRecipients } from "@/components/request/CcPanel"
import { cn, fmtDate, fmtDateTime, requestMatchesSearch } from "@/lib/utils"
import { scopeRequestsByModuleAccess, type UserWithModuleAccess } from "@/lib/access"
import { animationClasses } from "@/lib/animations"
import { requestsAPI } from "@/lib/apiClient"
import { useCommentCounts } from "@/hooks/useCommentCounts"
import { useViewedComments } from "@/hooks/useViewedComments"
import { useNewRequestsAndTasks } from "@/hooks/useNewRequestsAndTasks"
import { useCommentSearch } from "@/hooks/useCommentSearch"
import { NewItemsAlert } from "@/components/ui/NewItemsAlert"
import { CompanyBadge } from "@/components/ui/CompanyBadge"
import { LABEL_COLORS, LABEL_DOTS, buildLabelDrivenMaps } from "@/lib/statusPalette"
import { FINANCE_REQUEST_STATUSES, financeRequestStatuses, REQUIRED_DOCUMENTS_LABEL, REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"
import { modulesVisibleToFunction, requestDetailPathForModule, type FunctionId, functionForModule } from "@/lib/functionRegistry"

// ─── Constants ────────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<string, string> = {
  new: "New",
  in_progress: "In Progress",
  on_hold: "In Progress", // legacy alias
  in_customs: "In Customs",
  awaiting_approval: "Awaiting Approval",
  [REQUIRED_DOCUMENTS_STATUS]: REQUIRED_DOCUMENTS_LABEL,
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
}

// Color resolution comes from the shared label-driven palette in
// lib/statusPalette so all list pages stay consistent.

const STATUS_COLORS: Record<string, string> = {
  new:               LABEL_COLORS["New"],
  in_progress:       LABEL_COLORS["In Progress"],
  on_hold:           LABEL_COLORS["In Progress"],
  in_customs:        LABEL_COLORS["In Customs"],
  awaiting_approval: LABEL_COLORS["Awaiting Approval"],
  delivered:         LABEL_COLORS["Delivered"],
  completed:         LABEL_COLORS["Completed"],
  cancelled:         LABEL_COLORS["Cancelled"],
}

const STATUS_DOT: Record<string, string> = {
  new:               LABEL_DOTS["New"],
  in_progress:       LABEL_DOTS["In Progress"],
  on_hold:           LABEL_DOTS["In Progress"],
  in_customs:        LABEL_DOTS["In Customs"],
  awaiting_approval: LABEL_DOTS["Awaiting Approval"],
  delivered:         LABEL_DOTS["Delivered"],
  completed:         LABEL_DOTS["Completed"],
  cancelled:         LABEL_DOTS["Cancelled"],
}

const STATUS_PILL_ACTIVE: Record<string, string> = {
  new:               "bg-sky-500 border-sky-500 text-white",
  in_progress:       "bg-blue-600 border-blue-600 text-white",
  in_customs:        "bg-amber-600 border-amber-600 text-white",
  awaiting_approval: "bg-amber-600 border-amber-600 text-white",
  [REQUIRED_DOCUMENTS_STATUS]: "bg-orange-600 border-orange-600 text-white",
  delivered:         "bg-green-600 border-green-600 text-white",
  completed:         "bg-emerald-600 border-emerald-600 text-white",
  cancelled:         "bg-red-600 border-red-600 text-white",
}

const MODULE_COLORS: Record<string, string> = {
  shipping: "text-blue-700", maintenance: "text-purple-700",
  purchase: "text-green-700", event: "text-orange-600",
  travel: "text-pink-600", hr: "text-teal-700", general: "text-indigo-700",
}

const MODULE_DOT: Record<string, string> = {
  shipping: "bg-blue-500", maintenance: "bg-purple-500",
  purchase: "bg-green-500", event: "bg-orange-500",
  travel: "bg-pink-500", hr: "bg-teal-500", general: "bg-indigo-500",
}

const MODULE_PILL_ACTIVE: Record<string, string> = {
  shipping: "bg-blue-600 border-blue-600 text-white",
  maintenance: "bg-purple-600 border-purple-600 text-white",
  purchase: "bg-green-600 border-green-600 text-white",
  event: "bg-orange-500 border-orange-500 text-white",
  travel: "bg-pink-500 border-pink-500 text-white",
  hr: "bg-teal-600 border-teal-600 text-white",
  general: "bg-indigo-600 border-indigo-600 text-white",
}

const STATUSES = ["new", "in_progress", "in_customs", "awaiting_approval", "delivered", "completed", "cancelled"] as const
const MODULES  = ["shipping", "maintenance", "purchase", "event", "travel", "hr", "general"] as const

// Module-specific allowed statuses — drives the inline status dropdown so each
// row only offers statuses that make sense for its module.
const MODULE_STATUSES: Record<string, readonly string[]> = {
  shipping:    ["new", "awaiting_approval", "in_progress", "in_customs", "delivered", "cancelled"],
  maintenance: ["new", "in_progress", "completed", "cancelled"],
  purchase:    ["new", "in_progress", "awaiting_approval", "delivered", "cancelled"],
  event:       ["new", "in_progress", "delivered", "completed", "cancelled"],
  travel:      ["new", "awaiting_approval", "in_progress", "completed", "cancelled"],
  hr:          ["new", "in_progress", "completed"],
  general:     ["new", "in_progress", "completed", "cancelled"],
}

// Module-specific status labels — codes match the UI text 1:1.
const MODULE_STATUS_LABELS: Record<string, Record<string, string>> = {
  shipping:    { new: "New", awaiting_approval: "Awaiting Approval", in_progress: "In Progress", in_customs: "In Customs", delivered: "Delivered", cancelled: "Cancelled" },
  purchase:    { new: "New", in_progress: "In Progress", awaiting_approval: "Awaiting Approval", delivered: "Delivered", cancelled: "Cancelled" },
  maintenance: { new: "New", in_progress: "In Progress", completed: "Completed", cancelled: "Cancelled" },
  event:       { new: "New", in_progress: "In Progress", delivered: "Delivered", completed: "Completed", cancelled: "Cancelled" },
  travel:      { new: "New", awaiting_approval: "Awaiting Approval", in_progress: "In Progress", completed: "Completed", cancelled: "Cancelled" },
  hr:          { new: "New", in_progress: "In Progress", completed: "Completed" },
  general:     { new: "New", in_progress: "In Progress", completed: "Completed", cancelled: "Cancelled" },
}

const STAT_CARDS = [
  { key: "total",       label: "Total",             accentBg: "bg-slate-800",   accentBorder: "border-slate-800" },
  { key: "new",         label: "New",               accentBg: "bg-sky-500",     accentBorder: "border-sky-500" },
  { key: "in_progress", label: "In Progress",       accentBg: "bg-blue-600",    accentBorder: "border-blue-600" },
  { key: "in_customs",  label: "In Customs",        accentBg: "bg-amber-600",   accentBorder: "border-amber-600" },
  { key: "delivered",   label: "Delivered",         accentBg: "bg-green-600",   accentBorder: "border-green-600" },
  { key: "completed",   label: "Completed",         accentBg: "bg-emerald-600", accentBorder: "border-emerald-600" },
  { key: "cancelled",   label: "Cancelled",         accentBg: "bg-red-600",     accentBorder: "border-red-600" },
] as const

const FINANCE_STAT_CARDS = [STAT_CARDS[0], ...FINANCE_REQUEST_STATUSES.map(key => ({
  key, label: STATUS_LABELS[key], accentBg: STATUS_PILL_ACTIVE[key], accentBorder: "",
}))]

type SortKey = "id" | "title" | "module" | "status" | "createdAt" | "updatedAt"

const COLS: { key: SortKey; label: string; defaultW: number }[] = [
  { key: "id",        label: "Request ID",        defaultW: 150 },
  { key: "title",     label: "Request Title",     defaultW: 340 },
  { key: "createdAt", label: "Submitted",         defaultW: 120 },
  { key: "module",    label: "Module",            defaultW: 130 },
  { key: "status",    label: "Status",            defaultW: 130 },
  { key: "updatedAt", label: "Last Update Date",  defaultW: 120 },
]

function formatModule(m: string) { return m.charAt(0).toUpperCase() + m.slice(1) }

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function RequestsPage({ functionId = "admin" }: { functionId?: FunctionId }) {
  const { data: session } = useSession()
  // Match the request to the logged-in user by id, email (case-insensitive),
  // or session name — whichever the request was saved with. Older requests
  // may have been written before Google auth (USR-* style ids); newer ones
  // have the real session user id or just the email.
  const currentUserId    = session?.user?.id ?? ""
  const currentUserEmail = (session?.user?.email ?? "").toLowerCase()
  const currentUserName  = session?.user?.name ?? ""
  const canUpdateStatus = ((session?.user?.permissions as string[])?.includes("update_status") || (session?.user?.permissions as string[])?.includes("*")) ?? false

  const [requests, setRequests]         = useState<EngineRequest[]>([])
  const [search, setSearch]             = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [moduleFilter, setModuleFilter] = useState("all")
  const [sortKey, setSortKey]           = useState<SortKey>("updatedAt")
  const [sortDir, setSortDir]           = useState<"asc" | "desc">("desc")
  const [colWidths, setColWidths]       = useState<(number | null)[]>(() => COLS.map(() => null))
  const feedbackScope = `${functionId}:${currentUserEmail}`
  const [feedbackQueue, setFeedbackQueue] = useState<{
    scope: string
    requests: Pick<EngineRequest, "id" | "title" | "module">[]
  } | null>(null)
  const pendingFeedback = feedbackQueue?.scope === feedbackScope ? feedbackQueue.requests : []
  const [feedbackLoadError, setFeedbackLoadError] = useState(false)
  const [feedbackRetry, setFeedbackRetry] = useState(0)
  const [reminderDismissed, setReminderDismissed] = useState(false)
  const [overallFeedbackOpen, setOverallFeedbackOpen] = useState(false)
  const [overallRating, setOverallRating] = useState(0)
  const [overallComment, setOverallComment] = useState("")
  const [overallFeedbackSaving, setOverallFeedbackSaving] = useState(false)
  const [overallFeedbackError, setOverallFeedbackError] = useState("")
  const [overallFeedbackSubmitted, setOverallFeedbackSubmitted] = useState(false)
  const tableRef = useRef<HTMLTableElement>(null)

  const commentCounts = useCommentCounts(requests.map(r => r.id))
  const { viewedComments } = useViewedComments()
  const commentMatchIds = useCommentSearch(search)
  const { newRequestsCount, newTasksCount } = useNewRequestsAndTasks()

  useEffect(() => {
    const loadRequests = () => {
      let requests = getRequests()

      // Apply module-level access control if user has restrictions
      const userWithModules: UserWithModuleAccess = {
        id: session?.user?.id,
        email: session?.user?.email ?? undefined,
        role: session?.user?.role as string,
        readModules: (session?.user as any)?.readModules,
        readAllModules: (session?.user as any)?.readAllModules,
      }
      requests = scopeRequestsByModuleAccess(requests, userWithModules, session?.user)

      setRequests(requests)
    }
    loadRequests()
    window.addEventListener("storage", loadRequests)
    window.addEventListener("arp:storage", loadRequests)
    return () => {
      window.removeEventListener("storage", loadRequests)
      window.removeEventListener("arp:storage", loadRequests)
    }
  }, [session])

  useEffect(() => {
    if (!currentUserEmail) return
    const controller = new AbortController()
    setFeedbackLoadError(false)
    fetch(`/api/feedback/overall?function=${functionId}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Could not load requests awaiting feedback.")
        const data = await response.json()
        if (!controller.signal.aborted) setFeedbackQueue({ scope: feedbackScope, requests: data.requests })
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeedbackLoadError(true)
      })
    return () => controller.abort()
  }, [currentUserEmail, feedbackScope, functionId, feedbackRetry])

  useEffect(() => {
    if (!currentUserEmail) return
    const refresh = () => setFeedbackRetry(attempt => attempt + 1)
    window.addEventListener("focus", refresh)
    return () => window.removeEventListener("focus", refresh)
  }, [currentUserEmail])

  const onResizeMouseDown = useCallback((e: React.MouseEvent, idx: number) => {
    e.preventDefault(); e.stopPropagation()
    const startX = e.clientX
    const th = (e.currentTarget as HTMLElement).closest("th")
    const startW = th ? th.getBoundingClientRect().width : (colWidths[idx] ?? 120)
    const onMove = (ev: MouseEvent) => {
      const newW = Math.max(60, startW + ev.clientX - startX)
      setColWidths((prev) => prev.map((w, i) => i === idx ? newW : w))
    }
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp) }
    window.addEventListener("mousemove", onMove)
    window.addEventListener("mouseup", onUp)
  }, [colWidths])

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => d === "asc" ? "desc" : "asc")
    else { setSortKey(key); setSortDir("asc") }
  }

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <ChevronsUpDown className="h-3 w-3 ml-1 opacity-40 shrink-0" />
    return sortDir === "asc" ? <ChevronUp className="h-3 w-3 ml-1 shrink-0" /> : <ChevronDown className="h-3 w-3 ml-1 shrink-0" />
  }

  // Department wrappers pass their own function scope. The shared Admin page
  // retains the Administration scope by default.
  const visibleModules = useMemo(
    () => modulesVisibleToFunction(functionId),
    [functionId],
  )
  const userRequests = useMemo(() => requests.filter((r) => {
    if (!visibleModules.includes(r.module)) return false
    if (currentUserId && r.requesterId === currentUserId) return true
    if (currentUserEmail && (r.requesterEmail ?? "").toLowerCase() === currentUserEmail) return true
    if (currentUserName && r.requesterName === currentUserName) return true
    return false
  }), [requests, currentUserId, currentUserEmail, currentUserName, visibleModules])

  async function submitOverallFeedback() {
    if (!overallRating || pendingFeedback.length === 0) return
    setOverallFeedbackSaving(true)
    setOverallFeedbackError("")
    try {
      const response = await fetch("/api/feedback/overall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          function: functionId,
          requestIds: pendingFeedback.map(request => request.id),
          rating: overallRating,
          comment: overallComment,
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (response.status === 409) setFeedbackRetry(attempt => attempt + 1)
      if (!response.ok) throw new Error(data.error || "Overall feedback could not be submitted.")

      const coveredIds = new Set<string>(data.coveredRequestIds)
      setFeedbackQueue(current => current?.scope === feedbackScope
        ? { ...current, requests: current.requests.filter(request => !coveredIds.has(request.id)) }
        : current)
      setOverallRating(0)
      setOverallComment("")
      setFeedbackRetry(attempt => attempt + 1)
      setOverallFeedbackSubmitted(true)
      setOverallFeedbackOpen(false)
    } catch (error) {
      setOverallFeedbackError(error instanceof Error ? error.message : "Overall feedback could not be submitted.")
    } finally {
      setOverallFeedbackSaving(false)
    }
  }

  async function updateRequestStatus(id: string, status: string) {
    await changeRequestStatus(id, status, session?.user?.id ?? "")
    setFeedbackRetry(attempt => attempt + 1)
  }

  const filtered = useMemo(() => {
    let result = userRequests
    if (statusFilter !== "all") result = result.filter((r) => r.status === statusFilter)
    if (moduleFilter !== "all") result = result.filter((r) => r.module === moduleFilter)
    if (search.trim()) result = result.filter((r) => requestMatchesSearch(r, search) || commentMatchIds.has(r.id))
    return result.sort((a, b) => {
      const av = String(a[sortKey as keyof EngineRequest] ?? "")
      const bv = String(b[sortKey as keyof EngineRequest] ?? "")
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av)
    })
  }, [userRequests, statusFilter, moduleFilter, search, sortKey, sortDir, commentMatchIds])

  const counts = useMemo(() => ({
    total:       userRequests.length,
    [REQUIRED_DOCUMENTS_STATUS]: userRequests.filter((r) => r.status === REQUIRED_DOCUMENTS_STATUS).length,
    awaiting_approval: userRequests.filter((r) => r.status === "awaiting_approval").length,
    new:         userRequests.filter((r) => r.status === "new").length,
    in_progress: userRequests.filter((r) => r.status === "in_progress" || r.status === "on_hold").length,
    in_customs:  userRequests.filter((r) => r.status === "in_customs").length,
    delivered:   userRequests.filter((r) => r.status === "delivered").length,
    completed:   userRequests.filter((r) => r.status === "completed").length,
    cancelled:   userRequests.filter((r) => r.status === "cancelled").length,
  }), [userRequests])

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className={cn("flex flex-wrap items-center justify-between gap-3", animationClasses.headerFadeIn)}>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">My Requests</h1>
          <p className="text-muted-foreground text-sm mt-0.5">View all your requests across all modules</p>
        </div>
        {pendingFeedback.length > 0 && (
          <Button type="button" variant="outline" aria-expanded={overallFeedbackOpen} onClick={() => {
            setOverallFeedbackOpen(open => !open)
            setOverallFeedbackError("")
          }}>
            <Star className="h-4 w-4" />
            Rate all unrated requests ({pendingFeedback.length})
          </Button>
        )}
        {(newRequestsCount > 0 || newTasksCount > 0) && (
          <NewItemsAlert requestsCount={newRequestsCount} tasksCount={newTasksCount} variant="icon" className="ml-4" />
        )}
      </div>

      {feedbackLoadError && (
        <p role="status" className="text-sm text-muted-foreground">
          Could not check for unrated requests.{" "}
          <button type="button" className="underline" onClick={() => setFeedbackRetry(attempt => attempt + 1)}>Try again</button>
        </p>
      )}
      {overallFeedbackSubmitted && <p role="status" className="text-sm text-emerald-700">Your feedback has been recorded.</p>}
      {pendingFeedback.length > 0 && (!reminderDismissed || overallFeedbackOpen) && (
        <div className="rounded-xl border-2 border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0">
              <Star className="h-4.5 w-4.5 text-amber-700 fill-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-amber-900">
                  {pendingFeedback.length === 1
                    ? "1 completed request is waiting for your feedback"
                    : `${pendingFeedback.length} completed requests are waiting for your feedback`}
                </p>
                <button
                  type="button"
                  onClick={() => { setReminderDismissed(true); setOverallFeedbackOpen(false) }}
                  className="p-1 rounded hover:bg-amber-100 text-amber-700"
                  aria-label="Dismiss reminder"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-xs text-amber-700 mt-0.5">
                Help us improve — your rating takes seconds and shapes how the team handles future requests.
              </p>
              {overallFeedbackOpen && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-white/80 p-3">
                  <p className="mb-2 text-xs text-amber-800">One response covers all unrated completed requests in this portal.</p>
                  <p className="text-sm font-medium text-amber-950">How satisfied are you overall?</p>
                  <div className="mt-2 flex gap-1" role="radiogroup" aria-label="Overall satisfaction rating">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <button key={rating} type="button" role="radio" aria-checked={overallRating === rating} aria-label={`${rating} stars`} onClick={() => setOverallRating(rating)} className="rounded p-1 hover:bg-amber-100">
                        <Star className={cn("h-7 w-7", overallRating >= rating ? "fill-amber-400 text-amber-500" : "text-slate-300")} />
                      </button>
                    ))}
                  </div>
                  <textarea value={overallComment} onChange={(event) => setOverallComment(event.target.value)} maxLength={4000} rows={3} placeholder="Tell us about your overall experience (optional)" className="mt-3 w-full rounded-md border border-amber-200 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200" />
                  {overallFeedbackError && <p className="mt-2 text-sm text-red-700">{overallFeedbackError}</p>}
                  <div className="mt-3 flex justify-end gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setOverallFeedbackOpen(false)} disabled={overallFeedbackSaving}>Cancel</Button>
                    <Button type="button" size="sm" onClick={submitOverallFeedback} disabled={!overallRating || overallFeedbackSaving} className="bg-emerald-600 text-white hover:bg-emerald-700">
                      {overallFeedbackSaving ? "Submitting..." : "Submit overall feedback"}
                    </Button>
                  </div>
                </div>
              )}
              <p className="mt-3 text-xs font-medium text-amber-800">Or rate a specific request:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {pendingFeedback.slice(0, 5).map((r) => (
                  <Link
                    key={r.id}
                    href={`${requestDetailPathForModule(r.module, r.id)}?source=my-requests#feedback`}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white border border-amber-300 px-2.5 py-1 text-xs font-medium text-amber-900 hover:border-amber-400 hover:bg-amber-100 transition-colors"
                  >
                    <span className="font-semibold">{r.id}</span>
                    <span className="text-amber-700 truncate max-w-[180px]">— {r.title}</span>
                    <ArrowRight className="h-3 w-3 opacity-70" />
                  </Link>
                ))}
                {pendingFeedback.length > 5 && (
                  <span className="inline-flex items-center px-2 py-1 text-xs font-medium text-amber-700">
                    +{pendingFeedback.length - 5} more
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className={cn("grid grid-cols-4 gap-3", functionId === "finance" ? "lg:grid-cols-7" : "lg:grid-cols-8")}>
        {(functionId === "finance" ? FINANCE_STAT_CARDS : STAT_CARDS).map(({ key, label, accentBg, accentBorder }, index) => {
          const count = counts[key as keyof typeof counts]
          const isActive = key === "total"
            ? statusFilter === "all" && moduleFilter === "all"
            : statusFilter === key
          return (
            <button
              key={key}
              onClick={() => {
                if (key === "total") { setStatusFilter("all"); setModuleFilter("all") }
                else setStatusFilter((p) => p === key ? "all" : key)
              }}
              className={cn(
                "text-left rounded-xl border-2 px-4 py-3 transition-all hover:shadow-md",
                isActive
                  ? `${accentBg} ${accentBorder} text-white shadow-sm`
                  : "bg-white border-gray-100 hover:border-gray-200",
                
              )}
            >
              <p className={cn("text-[10px] font-semibold uppercase tracking-widest mb-1", isActive ? "text-white/70" : "text-gray-400")}>{label}</p>
              <p className={cn("text-2xl font-bold", isActive ? "text-white" : "text-gray-900")}>{count}</p>
            </button>
          )
        })}
      </div>

      {/* Table Card */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search all fields, emails, form details, or file names…"
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          {/* Status pills */}
          <div className="flex items-center gap-3 flex-wrap mt-1">
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest w-12 shrink-0">Status</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setStatusFilter("all")}
                className={cn("h-6 px-2.5 rounded text-[11px] font-medium border transition-all",
                  statusFilter === "all" ? "bg-gray-900 border-gray-900 text-white" : "bg-white border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                )}
              >All</button>
              {(functionId === "finance" ? FINANCE_REQUEST_STATUSES : STATUSES).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn("h-6 px-2.5 rounded text-[11px] font-medium border transition-all",
                    statusFilter === s ? STATUS_PILL_ACTIVE[s] : "bg-white border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  )}
                >{STATUS_LABELS[s]}</button>
              ))}
            </div>
          </div>

          {/* Module pills */}
          <div className="flex items-center gap-3 flex-wrap mt-0.5">
            <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-widest w-12 shrink-0">Module</span>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setModuleFilter("all")}
                className={cn("h-6 px-2.5 rounded text-[11px] font-medium border transition-all",
                  moduleFilter === "all" ? "bg-gray-900 border-gray-900 text-white" : "bg-white border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                )}
              >All</button>
              {visibleModules.map((m) => (
                <button
                  key={m}
                  onClick={() => setModuleFilter(m)}
                  className={cn("h-6 px-2.5 rounded text-[11px] font-medium border transition-all",
                    moduleFilter === m ? MODULE_PILL_ACTIVE[m] : "bg-white border-gray-200 text-gray-500 hover:border-gray-400 hover:text-gray-700"
                  )}
                >{formatModule(m)}</button>
              ))}
            </div>
          </div>

          <p className="text-sm text-muted-foreground font-normal mt-1">
            Showing {filtered.length} of {counts.total} requests
          </p>
        </CardHeader>

        {/* Table */}
        <div className="-mx-6 px-6 -mb-6 overflow-visible">
          <div className="overflow-x-auto overflow-y-visible">
            <table ref={tableRef} className="w-full text-sm border-collapse" style={{ tableLayout: colWidths.some(w => w !== null) ? "fixed" : "auto" }}>
            <colgroup>
              {colWidths.map((w, i) => <col key={i} style={w !== null ? { width: w } : undefined} />)}
              <col />
            </colgroup>
            <thead className="bg-slate-800">
              <tr className="border-b border-slate-700">
                {COLS.map((col, idx) => (
                  <th
                    key={col.key}
                    className="relative py-3 text-xs font-semibold text-slate-300 tracking-wide text-left select-none group"
                    style={{ paddingLeft: idx === 0 ? 20 : 12, paddingRight: 8 }}
                  >
                    <button onClick={() => handleSort(col.key)} className="inline-flex items-center gap-0.5 hover:text-white transition-colors w-full">
                      {col.label}
                      <SortIcon col={col.key} />
                    </button>
                    <span
                      onMouseDown={(e) => onResizeMouseDown(e, idx)}
                      className="absolute right-0 top-0 h-full w-4 flex items-center justify-center cursor-col-resize z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <span className="w-px h-4 bg-slate-500 rounded" />
                    </span>
                  </th>
                ))}
                <th className="bg-slate-800" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((req, i) => {
                const hasUnreadComments = (commentCounts[req.id] ?? 0) > (viewedComments[req.id] ?? 0)
                return (
                <tr key={req.id} className={cn(
                  "border-b border-gray-100 hover:bg-blue-50/30 transition-colors",
                  hasUnreadComments ? "bg-blue-50" : (i % 2 === 0 ? "bg-white" : "bg-gray-50/40"),
                  
                )}>
                  <td className="py-3 overflow-hidden" style={{ paddingLeft: 20, paddingRight: 8 }}>
                    <div className="flex items-center gap-2">
                      <Link href={`${requestDetailPathForModule(req.module, req.id)}?source=my-requests`} className="text-sm font-medium text-blue-600 truncate hover:underline">
                        {req.id}
                      </Link>
                      {(commentCounts[req.id] ?? 0) > 0 && (
                        <span className={cn(
                          "inline-flex items-center gap-1 flex-shrink-0 text-xs px-2 py-0.5 rounded-full font-semibold",
                          hasUnreadComments
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-700"
                        )}>
                          {commentCounts[req.id]}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 overflow-hidden">
                    <span className="text-sm font-medium text-gray-700 truncate block">{req.title}</span>
                    {req.status !== "draft" && ["purchase", "event", "maintenance", "shipping", "travel", "general"].includes(req.module) && currentUserEmail && req.requesterEmail?.toLowerCase() === currentUserEmail &&
                      <Link href={`${req.module === "shipping" ? `/shipping/${(req.payload as any)?.direction === "sending" ? "sending" : "receiving"}` : `/${req.module}`}/new?duplicate=${encodeURIComponent(req.id)}`} className="text-xs text-blue-600 hover:underline">Duplicate Request</Link>}
                    <RequestCcRecipients request={req} compact />
                  </td>
                  <td className="py-3 px-3">
                    <span className="text-sm font-medium text-gray-700 whitespace-nowrap">{fmtDateTime(req.createdAt)}</span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2">
                      <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", MODULE_COLORS[req.module] ?? "text-gray-600")}>
                        <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", MODULE_DOT[req.module] ?? "bg-gray-400")} />
                        {formatModule(req.module)}
                      </span>
                      {req.module === "shipping" && (() => {
                        const direction = (req.payload as any)?.direction
                        const isSending = direction === "sending"
                        return (
                          <span className={cn(
                            "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide",
                            isSending
                              ? "bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/30 dark:border-purple-900 dark:text-purple-300"
                              : "bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-300"
                          )}>
                            {isSending ? "Export" : "Import"}
                          </span>
                        )
                      })()}
                      {req.module === "hr" && (() => {
                        const hrType = (req.payload as any)?.hrType
                        const isOffboarding = hrType === "offboarding"
                        return (
                          <span className={cn(
                            "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide",
                            isOffboarding
                              ? "bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300"
                              : "bg-teal-50 text-teal-700 border border-teal-200 dark:bg-teal-950/30 dark:border-teal-900 dark:text-teal-300"
                          )}>
                            {isOffboarding ? "Offboarding" : "Onboarding"}
                          </span>
                        )
                      })()}
                    </div>
                    <CompanyBadge className="mt-1" module={req.module} requesterEmail={req.requesterEmail} companyId={req.companyId} companyName={req.companyName} />
                  </td>
                  <td className="py-3 px-3">
                    {(() => {
                      const statuses = functionForModule(req.module) === "finance" ? financeRequestStatuses(req) : MODULE_STATUSES[req.module] ?? STATUSES
                      const moduleLabels = { ...STATUS_LABELS, ...(MODULE_STATUS_LABELS[req.module] ?? {}) }
                      const { statusColors, statusDot } = buildLabelDrivenMaps(statuses, moduleLabels)
                      return (
                        <InlineStatusSelect
                          requestId={req.id}
                          currentStatus={req.status}
                          statuses={statuses}
                          statusColors={statusColors}
                          statusDot={statusDot}
                          statusLabels={moduleLabels}
                          onStatusChange={(nextStatus) => updateRequestStatus(req.id, nextStatus)}
                          canUpdateStatus={canUpdateStatus}
                        />
                      )
                    })()}
                  </td>
                  <td className="py-3 px-3">
                    <span className="text-sm font-medium text-gray-700 whitespace-nowrap">{fmtDateTime(req.updatedAt)}</span>
                  </td>
                </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-400 text-sm">
                    No records match the current filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>

            {filtered.length > 0 && (
              <div className="px-5 py-3 border-t border-gray-100 bg-gray-50/50 text-[11px] text-gray-400 text-right">
                Showing {filtered.length} of {counts.total} requests
              </div>
            )}
            </div>
          </div>
      </Card>
    </div>
  )
}
