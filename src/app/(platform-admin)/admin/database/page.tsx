"use client"

import { FileDropArea } from "@/components/ui/FileDropArea"
import { Fragment, useState, useRef, useEffect, useCallback } from "react"
import { useSession } from "next-auth/react"
import {
  Download, Upload, CheckCircle2, AlertTriangle, Clock, Shield, Trash2,
  Package, Wrench, ShoppingCart, CalendarDays, Plane, UserCog, ChevronRight, Inbox,
  Power, LogOut, RefreshCw, Save, CalendarClock,
  MessageSquare, Building2, Settings, Mail, RotateCcw, FileText,
  HardDrive, Plus, X,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  NON_REQUEST_STORES,
  ALL_REGISTERED_KEYS,
  discoverAllOwnedKeys,
  isOwnedKey,
  STORE_BY_KEY,
} from "@/lib/dataStoreRegistry"
import { fmtDateTime } from "@/lib/utils"
import type { DeletedRequest } from "@/lib/deletedRequestStore"
import { logAuditEvent } from "@/lib/auditLog"
import type { EngineRequest } from "@/services/engineService"
import { getRequestCompany } from "@/lib/userCompany"
import { FUNCTION_TEAM_ROLE, functionForModule, functionsForLegacyRequestId } from "@/lib/functionRegistry"

// ── Types ────────────────────────────────────────────────────────────────────

interface BackupManifest {
  /** "1.0" backups only contain `data` (browser localStorage).
   *  "1.1" adds server JSON; "1.2" also includes uploaded attachment files. */
  version: "1.0" | "1.1" | "1.2"
  createdAt: string
  createdBy: string
  /** Browser localStorage keys -> their parsed values. */
  data: Record<string, unknown>
  /** Server-side /app/data files (filename -> JSON content). Only present on 1.1+. */
  serverData?: Record<string, unknown>
  /** Actual uploaded files, encoded in the portable JSON archive (1.2+). */
  attachmentFiles?: unknown[]
}

type Status = { type: "success" | "error" | "idle"; message: string }

type SynologyBackupConfig = {
  enabled: boolean
  nasRoot: string
  scheduleTime: string
  scheduleFrequency: "daily" | "weekly" | "monthly" | "yearly"
  scheduleWeekday: number
  scheduleDay: number
  scheduleMonth: number
  scheduleUpdatedAt: string
  lastHostConfigAppliedAt: string | null
  lastAppliedScheduleUpdatedAt: string | null
  lastScheduledPeriod: string | null
  retentionDays: number
  pruneOldBackups: boolean
  backupAlertRecipientEmails: string[] | null
  runRequestedAt: string | null
  lastRequestHandledAt: string | null
  lastStartedAt: string | null
  lastSuccessAt: string | null
  lastFailureAt: string | null
  lastFailureMessage: string | null
  lastPostgresDump: string | null
}

type SynologyBackupHistoryEntry = {
  createdAt: string
  trigger: "scheduled" | "manual"
  postgresDump: string
  postgresDumpBytes: number
  postgresDumpSha256: string
  manifest: string
  appDataDestination: string
  dataArchive: string | null
  dataArchiveBytes: number | null
  dataArchiveSha256: string | null
  sourceAttachmentCount: number | null
  destinationAttachmentCount: number | null
}

type SynologyRestoreStatus = {
  id: string
  status: "queued" | "creating_safety_backup" | "validating" | "restoring" | "verifying" | "succeeded" | "failed"
  requestedAt: string
  requestedBy: string
  targetManifest: string
  targetCreatedAt: string
  message: string
  startedAt: string | null
  completedAt: string | null
  safetyBackupManifest: string | null
}

// ── Constants ────────────────────────────────────────────────────────────────

type ClearModuleDefinition = {
  id: string
  storageModule: string
  subtype?: "shipping_import" | "shipping_export" | "hr_onboarding" | "hr_offboarding"
  label: string
  icon: LucideIcon
  color: string
  bg: string
  border: string
}

// Clear modules are user-facing request types. Shipping and HR retain their
// shared stored module but are intentionally separated by their request subtype.
const REQUEST_MODULES: ClearModuleDefinition[] = [
  { id: "shipping_import", storageModule: "shipping", subtype: "shipping_import", label: "Shipping · Import", icon: Package, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
  { id: "shipping_export", storageModule: "shipping", subtype: "shipping_export", label: "Shipping · Export", icon: Package, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
  { id: "maintenance", storageModule: "maintenance", label: "Maintenance", icon: Wrench, color: "text-orange-600", bg: "bg-orange-50", border: "border-orange-200" },
  { id: "purchase", storageModule: "purchase", label: "Purchase", icon: ShoppingCart, color: "text-purple-600", bg: "bg-purple-50", border: "border-purple-200" },
  { id: "event", storageModule: "event", label: "Event", icon: CalendarDays, color: "text-pink-600", bg: "bg-pink-50", border: "border-pink-200" },
  { id: "travel", storageModule: "travel", label: "Travel", icon: Plane, color: "text-cyan-600", bg: "bg-cyan-50", border: "border-cyan-200" },
  { id: "hr_onboarding", storageModule: "hr", subtype: "hr_onboarding", label: "Onboarding", icon: UserCog, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { id: "hr_offboarding", storageModule: "hr", subtype: "hr_offboarding", label: "Offboarding", icon: UserCog, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { id: "general", storageModule: "general", label: "General", icon: Inbox, color: "text-indigo-600", bg: "bg-indigo-50", border: "border-indigo-200" },
  // HR function requests
  { id: "hr_general", storageModule: "hr_general", label: "HR · General Request", icon: UserCog, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { id: "hr_letter", storageModule: "hr_letter", label: "HR · Letter Request", icon: UserCog, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { id: "hr_travel_letter", storageModule: "hr_travel_letter", label: "HR · Travel Letter", icon: Plane, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  // Finance function requests
  { id: "finance_reimbursement", storageModule: "finance_reimbursement", label: "Finance · Reimbursement", icon: Package, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
  { id: "finance_travel_reimbursement", storageModule: "finance_travel_reimbursement", label: "Finance · Travel Reimbursement", icon: Plane, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
  { id: "finance_invoice_payment", storageModule: "finance_invoice_payment", label: "Finance · Pre Paid Invoice", icon: ShoppingCart, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
]

// Note: Team Requests is a view (filtered by direct manager), not a module —
// requests are stored under their original module id. No separate clear needed.

// Other clearable stores (non-request) — sourced from central registry so new stores
// added anywhere in the app automatically appear here.
const OTHER_STORES = NON_REQUEST_STORES

const FUNCTION_FEEDBACK_STORES = [
  { key: "feedback:admin", functionId: "admin", label: "Administration Feedback", description: "Administration Team surveys and completed responses only", icon: MessageSquare, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
  { key: "feedback:hr", functionId: "hr", label: "People Feedback", description: "People Team surveys and completed responses only", icon: MessageSquare, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { key: "feedback:finance", functionId: "finance", label: "Finance Feedback", description: "Finance Team surveys and completed responses only", icon: MessageSquare, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
] as const

const FUNCTION_NOTIFICATION_STORES = [
  { key: "notifications:admin", functionId: "admin", label: "Administration Notifications", description: "Administration Team notification history only", icon: Mail, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200" },
  { key: "notifications:hr", functionId: "hr", label: "People Notifications", description: "People Team notification history only", icon: Mail, color: "text-teal-600", bg: "bg-teal-50", border: "border-teal-200" },
  { key: "notifications:finance", functionId: "finance", label: "Finance Notifications", description: "Finance Team notification history only", icon: Mail, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
] as const

const SHARED_STORES = OTHER_STORES.filter(
  (store) => store.key !== "feedback_surveys" && store.key !== "feedback_responses" && store.key !== "arp_notifications"
)

// Server-side file stores shown in Clear by Data Type.
// These are data/*.json files on the server — not localStorage keys.
const SERVER_FILE_STORES = [
  {
    key: "server:requests",
    label: "Server Requests",
    description: "data/requests.json — all request records from every user",
    icon: Package, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200",
  },
  {
    key: "server:comments",
    label: "Server Comments",
    description: "data/comments.json — all comment threads on all requests",
    icon: MessageSquare, color: "text-slate-600", bg: "bg-slate-50", border: "border-slate-200",
  },
  {
    key: "server:feedback",
    label: "Requests Feedback",
    description: "data/feedback.json — employee feedback and satisfaction responses on requests",
    icon: MessageSquare, color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-200",
  },
  {
    key: "server:announcements",
    label: "Server Announcements",
    description: "data/announcements.json — sent history, drafts, templates, and scheduled announcement content",
    icon: Mail, color: "text-indigo-600", bg: "bg-indigo-50", border: "border-indigo-200",
  },
  {
    key: "server:company-data",
    label: "Server Company Data - Si-Ware",
    description: "data/company-data.json — suppliers, cost centers, managers, carriers, departments, sectors",
    icon: Building2, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200",
  },
  {
    key: "server:company-data-buchi",
    label: "Server Company Data - BUCHI",
    description: "data/company-data-buchi.json — BUCHI suppliers, cost centers, managers, carriers, departments, sectors",
    icon: Building2, color: "text-green-600", bg: "bg-green-50", border: "border-green-200",
  },
  {
    key: "server:platform-settings",
    label: "Platform Settings",
    description: "data/platform-settings.json — branding, login page, feedback survey config",
    icon: Settings, color: "text-gray-600", bg: "bg-gray-50", border: "border-gray-200",
  },
  {
    key: "server:email-config",
    label: "Email Configuration",
    description: "data/email-config.json — SMTP settings",
    icon: Mail, color: "text-orange-600", bg: "bg-orange-50", border: "border-orange-200",
  },
  {
    key: "server:notices",
    label: "What's New & Releases",
    description: "data/notices.json — published releases, features, improvements, and fixes",
    icon: MessageSquare, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200",
  },
  {
    key: "server:user-feedback",
    label: "Portal Feedback",
    description: "data/user-feedback.json — user feedback and improvement requests",
    icon: MessageSquare, color: "text-green-600", bg: "bg-green-50", border: "border-green-200",
  },
  {
    key: "server:notifications",
    label: "Server Notifications",
    description: "data/notifications.json — notification delivery records for all functions",
    icon: Mail, color: "text-amber-600", bg: "bg-amber-50", border: "border-amber-200",
  },
  {
    key: "server:attachments",
    label: "Request Attachments & Files",
    description: "Attachment metadata and uploaded supporting files from every request",
    icon: FileText, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-200",
  },
  {
    key: "server:deleted-requests",
    label: "Deleted Requests (Recycle Bin)",
    description: "Recoverable deleted requests; clearing this permanently empties the recycle bin",
    icon: RotateCcw, color: "text-green-600", bg: "bg-green-50", border: "border-green-200",
  },
  {
    key: "server:hr-sla-reminders",
    label: "People Team SLA Reminder History",
    description: "Open-request reminders and email delivery records for the People Team",
    icon: Clock, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200",
  },
  {
    key: "server:finance-sla-reminders",
    label: "Finance SLA Reminder History",
    description: "Sent Finance SLA reminder records; request data is not removed",
    icon: Clock, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200",
  },
  {
    key: "server:admin-sla-reminders",
    label: "Administration SLA Reminder History",
    description: "Administration SLA attention records; included in backup and restore without changing request data",
    icon: Clock, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200",
  },
  {
    key: "server:admin-surveys",
    label: "Platform Improvement Feedback",
    description: "Product feedback, bug reports, and feature requests submitted about the portal itself",
    icon: MessageSquare, color: "text-indigo-600", bg: "bg-indigo-50", border: "border-indigo-200",
  },
] as const

const SERVER_CLEAR_FILE_BY_KEY: Record<string, string> = {
  "server:comments": "comments.json",
  "server:announcements": "announcements.json",
  "server:notices": "notices.json",
  "server:notifications": "notifications.json",
  "server:attachments": "attachments.json",
  "server:deleted-requests": "deleted-requests.json",
  "server:hr-sla-reminders": "hr-sla-reminders.json",
  "server:finance-sla-reminders": "finance-sla-reminders.json",
  "server:admin-sla-reminders": "admin-sla-reminders.json",
  "server:admin-surveys": "admin-survey.json",
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function getRequests(): Array<Pick<EngineRequest, "module" | "payload">> {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem("arp_requests")
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function matchesRequestModule(request: Pick<EngineRequest, "module" | "payload">, definition: ClearModuleDefinition): boolean {
  if (request.module !== definition.storageModule) return false
  const payload = (request.payload ?? {}) as Record<string, unknown>
  if (definition.subtype === "shipping_import") return payload.direction !== "sending"
  if (definition.subtype === "shipping_export") return payload.direction === "sending"
  if (definition.subtype === "hr_onboarding") return payload.hrType === "onboarding"
  if (definition.subtype === "hr_offboarding") return payload.hrType === "offboarding"
  return true
}

function getRequestModuleDefinition(request: Pick<EngineRequest, "module" | "payload">): ClearModuleDefinition | undefined {
  return REQUEST_MODULES.find((definition) => matchesRequestModule(request, definition))
}

function clearModuleRequests(definition: ClearModuleDefinition): number {
  const all = getRequests()
  const filtered = all.filter((request) => !matchesRequestModule(request, definition))
  localStorage.setItem("arp_requests", JSON.stringify(filtered))
  return all.length - filtered.length
}

function clearFeedbackCacheForFunction(functionId: "admin" | "hr" | "finance") {
  for (const key of ["feedback_surveys", "feedback_responses"]) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) ?? "[]")
      if (!Array.isArray(parsed)) continue
      localStorage.setItem(key, JSON.stringify(parsed.filter((item) => functionForModule(item?.module ?? "") !== functionId)))
    } catch { /* a malformed legacy browser cache is left untouched */ }
  }
}

function clearNotificationCacheForFunction(functionId: "admin" | "hr" | "finance") {
  try {
    const parsed = JSON.parse(localStorage.getItem("arp_notifications") ?? "[]")
    if (!Array.isArray(parsed)) return
    const retained = parsed.flatMap((item: any) => {
      const scopes = Array.isArray(item?.functionIds) && item.functionIds.length
        ? item.functionIds
        : functionsForLegacyRequestId(item?.requestId)
      if (!scopes.includes(functionId)) return [item]
      const remainingScopes = scopes.filter((scope: string) => scope !== functionId)
      return remainingScopes.length ? [{ ...item, functionIds: remainingScopes }] : []
    })
    localStorage.setItem("arp_notifications", JSON.stringify(retained))
  } catch { /* a malformed legacy browser cache is left untouched */ }
}

async function collectBackup(): Promise<BackupManifest> {
  const data: Record<string, unknown> = {}
  // Discover all owned keys at runtime (registry + any present arp_*/admin_*/feedback_* keys)
  // so newly-added stores are captured even if the developer forgot to register them.
  discoverAllOwnedKeys().forEach((key) => {
    const raw = localStorage.getItem(key)
    if (raw) { try { data[key] = JSON.parse(raw) } catch { data[key] = raw } }
  })

  // Push the browser-local snapshot to the server so the downloadable
  // recovery archive captures the complete current picture.
  try {
    await fetch("/api/admin/browser-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data }),
    })
  } catch { /* best-effort */ }

  // Pull server JSON plus uploaded files so the download is a complete,
  // portable snapshot of every function and its supporting documents.
  let serverData: Record<string, unknown> = {}
  let attachmentFiles: unknown[] = []
  try {
    const res = await fetch("/api/admin/server-data")
    if (res.ok) {
      const json = await res.json()
      serverData = (json.data ?? {}) as Record<string, unknown>
      attachmentFiles = Array.isArray(json.attachmentFiles) ? json.attachmentFiles : []
    }
  } catch { /* best-effort: backup still saves localStorage even if server unreachable */ }

  return {
    version: "1.2",
    createdAt: new Date().toISOString(),
    createdBy: "admin",
    data,
    serverData,
    attachmentFiles,
  }
}

async function restoreBackup(manifest: BackupManifest) {
  const restored: string[] = []
  const skipped: string[] = []

  // Server-side portion (v1.1 backups). Older v1.0 backups simply lack this
  // key — fine, we just skip it and the user keeps whatever the server has.
  // Restore the server first: if its integrity validation or safety restore
  // fails, browser data is left untouched instead of creating a split state.
  if (manifest.serverData && Object.keys(manifest.serverData).length > 0) {
    try {
      const res = await fetch("/api/admin/server-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: manifest.serverData,
          attachmentFiles: manifest.attachmentFiles,
          manifest,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error ?? "The server data restore was rejected")
      }
      for (const f of json.restored ?? []) restored.push(`server:${f}`)
      for (const f of json.skipped ?? []) skipped.push(`server:${f}`)
      if (typeof json.restoredAttachmentFiles === "number") {
        restored.push(`attachment files (${json.restoredAttachmentFiles})`)
      }
    } catch (error) {
      throw error instanceof Error ? error : new Error("The server data restore failed")
    }
  }

  // Apply browser data only after the server has accepted and completed its
  // portion of the restore.
  Object.entries(manifest.data ?? {}).forEach(([key, value]) => {
    try { localStorage.setItem(key, JSON.stringify(value)); restored.push(key) }
    catch { skipped.push(key) }
  })

  return { restored, skipped }
}

function clearAllOwnedKeys(): number {
  // Clear every registered key plus every runtime-discovered owned key.
  const keys = new Set<string>(ALL_REGISTERED_KEYS)
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && isOwnedKey(k)) keys.add(k)
  }
  keys.forEach((k) => localStorage.removeItem(k))
  return keys.size
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  })
}

function extractRequestsFromJson(value: unknown): EngineRequest[] {
  if (Array.isArray(value)) return value as EngineRequest[]
  if (!value || typeof value !== "object") {
    throw new Error("The JSON must contain a request object or an array of requests.")
  }

  const record = value as Record<string, unknown>
  if (typeof record.id === "string") return [record as unknown as EngineRequest]
  if (record.request && typeof record.request === "object" && !Array.isArray(record.request)) {
    return [record.request as EngineRequest]
  }
  if (Array.isArray(record.requests)) return record.requests as EngineRequest[]
  if (Array.isArray(record.data)) return record.data as EngineRequest[]

  const backupData = record.data as Record<string, unknown> | undefined
  if (backupData && Array.isArray(backupData.arp_requests)) {
    return backupData.arp_requests as EngineRequest[]
  }

  throw new Error("No request record was found in this JSON file.")
}

// ── Sub-components ───────────────────────────────────────────────────────────

function StatusAlert({ status }: { status: Status }) {
  if (status.type === "idle") return null
  const ok = status.type === "success"
  return (
    <div className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm ${ok ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"}`}>
      {ok ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />}
      <span>{status.message}</span>
    </div>
  )
}

export default function DatabasePage() {
  const { data: session } = useSession()
  const actorName  = session?.user?.name  ?? session?.user?.email ?? "Admin"
  const actorEmail = session?.user?.email ?? ""

  const [backupStatus, setBackupStatus]     = useState<Status>({ type: "idle", message: "" })
  const [restoreStatus, setRestoreStatus]   = useState<Status>({ type: "idle", message: "" })
  const [clearAllStatus, setClearAllStatus] = useState<Status>({ type: "idle", message: "" })
  const [storeStatus, setStoreStatus]       = useState<Status>({ type: "idle", message: "" })
  const [moduleStatus, setModuleStatus]     = useState<Status>({ type: "idle", message: "" })
  const [importStatus, setImportStatus]     = useState<Status>({ type: "idle", message: "" })
  const [moduleCounts, setModuleCounts]     = useState<Record<string, number>>({})
  const [moduleCountsLoading, setModuleCountsLoading] = useState(true)
  const [importModule, setImportModule]     = useState<string>("shipping_import")
  const [importingRequests, setImportingRequests] = useState(false)

  const [restoring, setRestoring]               = useState(false)
  const [restorePreview, setRestorePreview]     = useState<BackupManifest | null>(null)
  const [lastBackupTime, setLastBackupTime]     = useState<string | null>(null)
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false)
  const [clearAllConfirmText, setClearAllConfirmText] = useState("")
  // Maintenance Mode + Force Sign-out state.
  const [maintenance, setMaintenance] = useState(false)
  const [maintenanceMessage, setMaintenanceMessage] = useState("")
  const [maintenanceStatus, setMaintenanceStatus] = useState<Status>({ type: "idle", message: "" })
  const [signoutStatus, setSignoutStatus] = useState<Status>({ type: "idle", message: "" })
  const [showSignoutConfirm, setShowSignoutConfirm] = useState(false)
  const [recoverStatus, setRecoverStatus] = useState<Status>({ type: "idle", message: "" })

  // ── Scheduled Maintenance Announcement state ──────────────────────────────
  const [scheduledMaintenanceEnabled, setScheduledMaintenanceEnabled] = useState(false)
  const [showScheduledMaintenanceForm, setShowScheduledMaintenanceForm] = useState(false)
  const [scheduledMaintenanceMessage, setScheduledMaintenanceMessage] = useState("")
  const [scheduledMaintenanceStart, setScheduledMaintenanceStart] = useState("")
  const [scheduledMaintenanceEnd, setScheduledMaintenanceEnd] = useState("")
  const [scheduledMaintenanceStatus, setScheduledMaintenanceStatus] = useState<Status>({ type: "idle", message: "" })

  const [synologyBackup, setSynologyBackup]       = useState<SynologyBackupConfig | null>(null)
  const [synologyHistory, setSynologyHistory]     = useState<SynologyBackupHistoryEntry[]>([])
  const [synologyStatus, setSynologyStatus]       = useState<Status>({ type: "idle", message: "" })
  const [synologySaving, setSynologySaving]       = useState(false)
  const [synologyRestoreStatus, setSynologyRestoreStatus] = useState<SynologyRestoreStatus | null>(null)
  const [restoreSynologyEntry, setRestoreSynologyEntry] = useState<SynologyBackupHistoryEntry | null>(null)
  const [synologyRestoreConfirm, setSynologyRestoreConfirm] = useState("")
  const [synologyRestoreAcknowledged, setSynologyRestoreAcknowledged] = useState(false)
  const [synologyRestoreSubmitting, setSynologyRestoreSubmitting] = useState(false)
  const [backupAlertRecipientInput, setBackupAlertRecipientInput] = useState("")
  const [synologyHistoryVisibleCount, setSynologyHistoryVisibleCount] = useState(8)
  const [reauthAction, setReauthAction] = useState<"restore" | "purge" | null>(null)
  const [reauthPassword, setReauthPassword] = useState("")
  const [reauthStatus, setReauthStatus] = useState<Status>({ type: "idle", message: "" })
  const [reauthSubmitting, setReauthSubmitting] = useState(false)
  const pendingProtectedAction = useRef<null | (() => Promise<void>)>(null)

  const refreshModuleCounts = useCallback(async () => {
    setModuleCountsLoading(true)
    let requests = getRequests()

    try {
      const res = await fetch("/api/requests", { cache: "no-store" })
      if (res.ok) {
        const json = await res.json()
        if (Array.isArray(json?.data)) requests = json.data
      }
    } catch {
      // Fall back to the browser cache when the server is unavailable.
    }

    const counts: Record<string, number> = {}
    REQUEST_MODULES.forEach((definition) => {
      counts[definition.id] = requests.filter((request) => matchesRequestModule(request, definition)).length
    })
    setModuleCounts(counts)
    setModuleCountsLoading(false)
  }, [])

  useEffect(() => {
    void refreshModuleCounts()
    const refresh = () => { void refreshModuleCounts() }
    window.addEventListener("focus", refresh)
    window.addEventListener("storage", refresh)
    window.addEventListener("arp:storage", refresh)
    return () => {
      window.removeEventListener("focus", refresh)
      window.removeEventListener("storage", refresh)
      window.removeEventListener("arp:storage", refresh)
    }
  }, [refreshModuleCounts])

  // Pull deleted requests on mount.
  useEffect(() => {
    void fetch("/api/requests/deleted").then(async (res) => {
      if (!res.ok) return
      const json = await res.json()
      if (Array.isArray(json.data)) setDeletedRequests(json.data)
    }).catch(() => {})
  }, [])

  // Pull current maintenance flag on mount so the toggle reflects reality.
  useEffect(() => {
    void fetch("/api/admin/maintenance").then(async (res) => {
      if (!res.ok) return
      const json = await res.json()
      setMaintenance(Boolean(json.maintenance))
      setMaintenanceMessage(json.maintenanceMessage ?? "")
      // Load scheduled maintenance announcement
      if (json.scheduledMaintenance?.enabled) {
        setScheduledMaintenanceEnabled(true)
        setScheduledMaintenanceMessage(json.scheduledMaintenance.announcementMessage)
        setScheduledMaintenanceStart(json.scheduledMaintenance.startTime.slice(0, 16))
        setScheduledMaintenanceEnd(json.scheduledMaintenance.endTime.slice(0, 16))
      }
    }).catch(() => {})

  }, [])

  const refreshSynologyBackup = useCallback(() => {
    void fetch("/api/admin/synology-backup", { cache: "no-store" }).then(async (res) => {
      if (!res.ok) return
      const json = await res.json()
      if (json.config) setSynologyBackup(json.config as SynologyBackupConfig)
      if (Array.isArray(json.history)) setSynologyHistory(json.history as SynologyBackupHistoryEntry[])
      setSynologyRestoreStatus(json.restoreStatus ? json.restoreStatus as SynologyRestoreStatus : null)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    refreshSynologyBackup()
    window.addEventListener("focus", refreshSynologyBackup)
    const refresh = window.setInterval(refreshSynologyBackup, 60_000)
    return () => {
      window.removeEventListener("focus", refreshSynologyBackup)
      window.clearInterval(refresh)
    }
  }, [refreshSynologyBackup])

  async function beginProtectedDatabaseAction(action: "restore" | "purge", next: () => Promise<void>) {
    try {
      const response = await fetch("/api/admin/database-reauth", { cache: "no-store" })
      const json = await response.json().catch(() => ({}))
      if (response.ok && json.verified?.valid) {
        await next()
        return
      }
    } catch { /* Open the confirmation dialog below. */ }
    pendingProtectedAction.current = next
    setReauthAction(action)
    setReauthPassword("")
    setReauthStatus({ type: "idle", message: "" })
  }

  async function completeDatabaseReauth(mode: "password" | "sso") {
    setReauthSubmitting(true)
    setReauthStatus({ type: "idle", message: "" })
    try {
      const response = await fetch("/api/admin/database-reauth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "password" ? { password: reauthPassword } : { sso: true }),
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.error ?? "Reauthentication failed")
      const next = pendingProtectedAction.current
      pendingProtectedAction.current = null
      setReauthAction(null)
      setReauthPassword("")
      if (next) await next()
    } catch (error) {
      setReauthStatus({ type: "error", message: error instanceof Error ? error.message : "Reauthentication failed" })
    } finally {
      setReauthSubmitting(false)
    }
  }

  async function toggleMaintenance(next: boolean) {
    setMaintenanceStatus({ type: "idle", message: "" })
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenance: next, maintenanceMessage }),
      })
      if (!res.ok) throw new Error(await res.text())
      setMaintenance(next)
      logAuditEvent({ actor: actorName, actorEmail, action: "maintenance_toggled", targetId: "", targetTitle: "Maintenance Mode", module: "database", details: next ? "Maintenance mode turned ON — non-admin users blocked" : "Maintenance mode turned OFF — portal open to everyone" })
      setMaintenanceStatus({
        type: "success",
        message: next
          ? "Maintenance mode ON — non-admin users will be redirected to the maintenance page."
          : "Maintenance mode OFF — the app is open to everyone again.",
      })
    } catch (e: any) {
      setMaintenanceStatus({ type: "error", message: `Failed to update maintenance mode: ${e?.message ?? "unknown"}` })
    }
  }

  async function saveMaintenanceMessage() {
    setMaintenanceStatus({ type: "idle", message: "" })
    try {
      const res = await fetch("/api/admin/maintenance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceMessage }),
      })
      if (!res.ok) throw new Error(await res.text())
      logAuditEvent({ actor: actorName, actorEmail, action: "maintenance_message_updated", targetId: "", targetTitle: "Maintenance Message", module: "database", details: `Maintenance message updated: "${maintenanceMessage.slice(0, 80)}${maintenanceMessage.length > 80 ? "…" : ""}"` })
      setMaintenanceStatus({ type: "success", message: "Message updated." })
    } catch (e: any) {
      setMaintenanceStatus({ type: "error", message: `Failed to save message: ${e?.message ?? "unknown"}` })
    }
  }

  async function recoverAttachments() {
    setRecoverStatus({ type: "idle", message: "" })
    try {
      const res = await fetch("/api/admin/recover-attachments", { method: "POST" })
      if (!res.ok) throw new Error(await res.text())
      const data = await res.json()
      if (data.recovered === 0) {
        setRecoverStatus({ type: "success", message: "No orphaned files found — all attachments are already registered." })
      } else {
        setRecoverStatus({ type: "success", message: `Recovered ${data.recovered} file(s) from disk. They will now appear in the Attachments tab.` })
      }
    } catch (e: any) {
      setRecoverStatus({ type: "error", message: `Failed to recover attachments: ${e?.message ?? "unknown"}` })
    }
  }

  async function forceSignoutAll() {
    setSignoutStatus({ type: "idle", message: "" })
    try {
      const res = await fetch("/api/admin/maintenance", { method: "POST" })
      if (!res.ok) throw new Error(await res.text())
      setShowSignoutConfirm(false)
      logAuditEvent({ actor: actorName, actorEmail, action: "force_signout_all", targetId: "", targetTitle: "Force Sign Out All", module: "database", details: "All active sessions invalidated — every user redirected to login" })
      setSignoutStatus({
        type: "success",
        message: "All sessions invalidated. Every user (including you) will be redirected to login on their next request.",
      })
    } catch (e: any) {
      setSignoutStatus({ type: "error", message: `Failed to force sign-out: ${e?.message ?? "unknown"}` })
    }
  }

  async function saveScheduledMaintenance() {
    setScheduledMaintenanceStatus({ type: "idle", message: "" })
    if (!scheduledMaintenanceMessage.trim() || !scheduledMaintenanceStart || !scheduledMaintenanceEnd) {
      setScheduledMaintenanceStatus({ type: "error", message: "Please fill in all fields" })
      return
    }

    try {
      const startDate = new Date(scheduledMaintenanceStart)
      const endDate = new Date(scheduledMaintenanceEnd)

      if (endDate <= startDate) {
        setScheduledMaintenanceStatus({ type: "error", message: "End time must be after start time" })
        return
      }

      const res = await fetch("/api/admin/maintenance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledMaintenance: {
            enabled: true,
            startTime: startDate.toISOString(),
            endTime: endDate.toISOString(),
            announcementMessage: scheduledMaintenanceMessage,
          },
        }),
      })
      if (!res.ok) throw new Error(await res.text())

      logAuditEvent({
        actor: actorName,
        actorEmail,
        action: "maintenance_scheduled",
        targetId: "",
        targetTitle: "Scheduled Maintenance Announcement",
        module: "database",
        details: `Scheduled maintenance from ${startDate.toLocaleString()} to ${endDate.toLocaleString()}`,
      })

      setScheduledMaintenanceStatus({
        type: "success",
        message: "Maintenance announcement scheduled. Users will see a banner 72 hours before the start time.",
      })
      setTimeout(() => {
        setScheduledMaintenanceStatus({ type: "idle", message: "" })
        setShowScheduledMaintenanceForm(false)
      }, 3000)
    } catch (e: any) {
      setScheduledMaintenanceStatus({ type: "error", message: `Failed to schedule maintenance: ${e?.message ?? "unknown"}` })
    }
  }

  function updateSynologyBackup(patch: Partial<SynologyBackupConfig>) {
    setSynologyBackup((current) => current ? { ...current, ...patch } : current)
  }

  function addBackupAlertRecipient() {
    if (!synologyBackup) return
    const email = backupAlertRecipientInput.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSynologyStatus({ type: "error", message: "Enter a valid email address before adding it." })
      return
    }
    const current = synologyBackup.backupAlertRecipientEmails ?? []
    if (!current.includes(email)) updateSynologyBackup({ backupAlertRecipientEmails: [...current, email] })
    setBackupAlertRecipientInput("")
    setSynologyStatus({ type: "idle", message: "" })
  }

  async function saveSynologyBackup() {
    if (!synologyBackup) return
    setSynologySaving(true)
    setSynologyStatus({ type: "idle", message: "" })
    try {
      const response = await fetch("/api/admin/synology-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          settings: {
            enabled: synologyBackup.enabled,
            nasRoot: synologyBackup.nasRoot,
            scheduleTime: synologyBackup.scheduleTime,
            scheduleFrequency: synologyBackup.scheduleFrequency,
            scheduleWeekday: synologyBackup.scheduleWeekday,
            scheduleDay: synologyBackup.scheduleDay,
            scheduleMonth: synologyBackup.scheduleMonth,
            retentionDays: synologyBackup.retentionDays,
            pruneOldBackups: synologyBackup.pruneOldBackups,
            backupAlertRecipientEmails: synologyBackup.backupAlertRecipientEmails,
          },
        }),
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.error ?? "Could not save Synology backup settings")
      if (json.config) setSynologyBackup(json.config as SynologyBackupConfig)
      setSynologyStatus({ type: "success", message: "Synology backup settings saved. The backup host service will use them within five minutes." })
    } catch (error) {
      setSynologyStatus({ type: "error", message: error instanceof Error ? error.message : "Could not save Synology backup settings" })
    } finally {
      setSynologySaving(false)
    }
  }

  async function requestSynologyBackup() {
    setSynologySaving(true)
    setSynologyStatus({ type: "idle", message: "" })
    try {
      const response = await fetch("/api/admin/synology-backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run" }),
      })
      const json = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(json.error ?? "Could not request a Synology backup")
      if (json.config) setSynologyBackup(json.config as SynologyBackupConfig)
      setSynologyStatus({ type: "success", message: "Synology backup queued. The backup host service will start it within five minutes." })
    } catch (error) {
      setSynologyStatus({ type: "error", message: error instanceof Error ? error.message : "Could not request a Synology backup" })
    } finally {
      setSynologySaving(false)
    }
  }

  function openSynologyRestore(entry: SynologyBackupHistoryEntry) {
    setRestoreSynologyEntry(entry)
    setSynologyRestoreConfirm("")
    setSynologyRestoreAcknowledged(false)
  }

  async function queueSynologyRestore() {
    if (!restoreSynologyEntry) return
    await beginProtectedDatabaseAction("restore", async () => {
      setSynologyRestoreSubmitting(true)
      setSynologyStatus({ type: "idle", message: "" })
      try {
        const response = await fetch("/api/admin/synology-restore", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            manifest: restoreSynologyEntry.manifest,
            confirmation: synologyRestoreConfirm,
            safetyAcknowledged: synologyRestoreAcknowledged,
          }),
        })
        const json = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(json.error ?? "Could not queue the Synology restore")
        setSynologyRestoreStatus(json.status as SynologyRestoreStatus)
        setRestoreSynologyEntry(null)
        setSynologyStatus({ type: "success", message: "Restore queued. The host will create and verify a fresh Synology safety backup before it changes live data." })
        refreshSynologyBackup()
      } catch (error) {
        setSynologyStatus({ type: "error", message: error instanceof Error ? error.message : "Could not queue the Synology restore" })
      } finally {
        setSynologyRestoreSubmitting(false)
      }
    })
  }

  // Per-module confirm
  const [confirmModule, setConfirmModule] = useState<string | null>(null)
  // Per-store confirm (localStorage)
  const [confirmStore, setConfirmStore]   = useState<string | null>(null)
  // Per server-file confirm
  const [confirmServerStore, setConfirmServerStore] = useState<string | null>(null)
  const [serverStoreStatus, setServerStoreStatus] = useState<Status>({ type: "idle", message: "" })

  // ── Deleted Requests (Recycle Bin) state ──────────────────────────────────
  const [deletedRequests, setDeletedRequests] = useState<DeletedRequest[]>([])
  const [deletedStatus, setDeletedStatus] = useState<Status>({ type: "idle", message: "" })
  const [showPurgeAllConfirm, setShowPurgeAllConfirm] = useState(false)
  const [purgeAllConfirmText, setPurgeAllConfirmText] = useState("")
  const [confirmPurgeId, setConfirmPurgeId] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)

  // ── Recycle Bin: Restore ──────────────────────────────────────────────────
  async function handleRestore(id: string) {
    setDeletedStatus({ type: "idle", message: "" })
    try {
      const res = await fetch("/api/requests/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      if (!res.ok) throw new Error(await res.text())
      setDeletedRequests((prev) => prev.filter((d) => d.request.id !== id))
      setDeletedStatus({ type: "success", message: `Request ${id} has been restored and is live again.` })
      await refreshModuleCounts()
    } catch (e: any) {
      setDeletedStatus({ type: "error", message: `Restore failed: ${e?.message ?? "Unknown error"}` })
    }
  }

  // ── Recycle Bin: Purge one ────────────────────────────────────────────────
  async function handlePurgeOne(id: string) {
    setDeletedStatus({ type: "idle", message: "" })
    setConfirmPurgeId(null)
    try {
      const res = await fetch(`/api/requests/deleted?id=${encodeURIComponent(id)}`, { method: "DELETE" })
      if (!res.ok) throw new Error(await res.text())
      setDeletedRequests((prev) => prev.filter((d) => d.request.id !== id))
      setDeletedStatus({ type: "success", message: `Request ${id} permanently purged from the recycle bin.` })
    } catch (e: any) {
      setDeletedStatus({ type: "error", message: `Purge failed: ${e?.message ?? "Unknown error"}` })
    }
  }

  // ── Recycle Bin: Purge all ────────────────────────────────────────────────
  async function handlePurgeAll() {
    setDeletedStatus({ type: "idle", message: "" })
    setShowPurgeAllConfirm(false)
    setPurgeAllConfirmText("")
    try {
      const res = await fetch("/api/requests/deleted", { method: "DELETE" })
      if (!res.ok) throw new Error(await res.text())
      setDeletedRequests([])
      setDeletedStatus({ type: "success", message: "Recycle bin emptied — all deleted requests permanently purged." })
    } catch (e: any) {
      setDeletedStatus({ type: "error", message: `Purge all failed: ${e?.message ?? "Unknown error"}` })
    }
  }

  // ── Backup ────────────────────────────────────────────────────────────────
  async function handleBackup() {
    try {
      const manifest = await collectBackup()
      const json = JSON.stringify(manifest, null, 2)
      const blob = new Blob([json], { type: "application/json" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      const now  = new Date()
      const dd   = String(now.getDate()).padStart(2, "0")
      const mo   = String(now.getMonth() + 1).padStart(2, "0")
      const yyyy = now.getFullYear()
      let   h    = now.getHours()
      const min  = String(now.getMinutes()).padStart(2, "0")
      const sec  = String(now.getSeconds()).padStart(2, "0")
      const ampm = h >= 12 ? "PM" : "AM"
      h = h % 12 || 12
      const filename = `Backup-${dd}-${mo}-${yyyy} - ${String(h).padStart(2, "0")}.${min}.${sec} ${ampm}.json`
      a.href = url; a.download = filename; a.click()
      URL.revokeObjectURL(url)
      setLastBackupTime(new Date().toISOString())
      const localCount  = Object.keys(manifest.data ?? {}).length
      const serverCount = Object.keys(manifest.serverData ?? {}).length
      const attachmentCount = manifest.attachmentFiles?.length ?? 0
      logAuditEvent({ actor: actorName, actorEmail, action: "database_backup", targetId: "", targetTitle: "Database Backup", module: "database", details: `Downloaded ${filename} (${localCount} browser + ${serverCount} server stores)` })
      setBackupStatus({
        type: "success",
        message: `Backup downloaded — ${localCount} browser store${localCount !== 1 ? "s" : ""}` +
                 (serverCount > 0 ? ` + ${serverCount} server file${serverCount !== 1 ? "s" : ""}` : "") +
                 (attachmentCount > 0 ? ` + ${attachmentCount} uploaded file${attachmentCount !== 1 ? "s" : ""}` : "") +
                 ` exported as ${filename}`,
      })
    } catch (e: any) {
      setBackupStatus({ type: "error", message: `Backup failed: ${e?.message ?? "Unknown error"}` })
    }
  }

  // ── Restore ───────────────────────────────────────────────────────────────
  function handleRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setRestoreStatus({ type: "idle", message: "" })
    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const manifest: BackupManifest = JSON.parse(ev.target?.result as string)
        // Accept legacy backups as well as 1.2 backups with attachment files.
        if ((manifest.version !== "1.0" && manifest.version !== "1.1" && manifest.version !== "1.2") || !manifest.data) {
          throw new Error("Invalid backup file format")
        }
        setRestorePreview(manifest)
        setRestoring(false)
        if (fileInputRef.current) fileInputRef.current.value = ""
        return
      } catch (err: any) {
        setRestoreStatus({ type: "error", message: `Restore failed: ${err?.message ?? "Invalid file"}` })
      } finally {
        setRestoring(false)
        if (fileInputRef.current) fileInputRef.current.value = ""
      }
    }
    reader.readAsText(file)
  }

  async function confirmRestore() {
    await beginProtectedDatabaseAction("restore", performRestore)
  }

  async function performRestore() {
    if (!restorePreview) return
    setRestoring(true)
    setRestoreStatus({ type: "idle", message: "" })
    try {
      const { restored, skipped } = await restoreBackup(restorePreview)
      logAuditEvent({ actor: actorName, actorEmail, action: "database_restore", targetId: "", targetTitle: "Database Restore", module: "database", details: `Restored from backup dated ${fmt(restorePreview.createdAt)} — ${restored.length} stores restored${skipped.length ? `, ${skipped.length} skipped` : ""}` })
      setRestoreStatus({ type: "success", message: `Restore complete — ${restored.length} item${restored.length !== 1 ? "s" : ""} restored from ${fmt(restorePreview.createdAt)}${skipped.length ? `. ${skipped.length} skipped.` : ""}. A pre-restore safety snapshot was created on the server.` })
      setRestorePreview(null)
      await refreshModuleCounts()
    } catch (err: any) {
      setRestoreStatus({ type: "error", message: `Restore failed: ${err?.message ?? "Invalid file"}` })
    } finally {
      setRestoring(false)
    }
  }

  async function handleImportRequests(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setImportingRequests(true)
    setImportStatus({ type: "idle", message: "" })

    try {
      const parsed = JSON.parse(await file.text()) as unknown
      const requests = extractRequestsFromJson(parsed)
      if (requests.length === 0) {
        throw new Error("The JSON file does not contain any requests.")
      }

      const importDefinition = REQUEST_MODULES.find((definition) => definition.id === importModule)
      if (!importDefinition) throw new Error("Select a valid module before importing.")
      const mismatched = requests.find((request) =>
        request?.module !== importDefinition.storageModule || !matchesRequestModule(request as EngineRequest, importDefinition)
      )
      if (mismatched) {
        throw new Error(
          `Request ${mismatched.id || "(missing ID)"} does not belong to ${importDefinition.label}.`
        )
      }

      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "import", module: importDefinition.storageModule, requests }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error ?? "Import failed")

      const syncRes = await fetch("/api/requests", { cache: "no-store" })
      if (syncRes.ok) {
        const syncJson = await syncRes.json()
        if (Array.isArray(syncJson?.data)) {
          localStorage.setItem("arp_requests", JSON.stringify(syncJson.data))
          window.dispatchEvent(new Event("arp:storage"))
        }
      }

      const moduleLabel = importDefinition.label
      const importedCount = Number(json.imported) || requests.length
      logAuditEvent({
        actor: actorName,
        actorEmail,
        action: "database_import",
        targetId: requests.length === 1 ? requests[0].id : "",
        targetTitle: `${moduleLabel} Request Import`,
        module: "database",
        details: `Imported ${importedCount} ${moduleLabel} request${importedCount !== 1 ? "s" : ""} from ${file.name}`,
      })
      setImportStatus({
        type: "success",
        message: `${importedCount} ${moduleLabel} request${importedCount !== 1 ? "s" : ""} imported successfully.`,
      })
      await refreshModuleCounts()
    } catch (error) {
      setImportStatus({
        type: "error",
        message: `Import failed: ${error instanceof Error ? error.message : "Invalid JSON file"}`,
      })
    } finally {
      setImportingRequests(false)
      if (importInputRef.current) importInputRef.current.value = ""
    }
  }

  // ── Clear All ─────────────────────────────────────────────────────────────
  async function handleClearAll() {
    await beginProtectedDatabaseAction("purge", performClearAll)
  }

  async function performClearAll() {
    const cleared = clearAllOwnedKeys()
    // Wipe every clearable server-side file: requests.json, comments.json,
    // feedback.json, company-data.json. users.json / roles.json are
    // intentionally `clearable: false` so admins can't lock themselves out.
    let serverCleared = 0
    try {
      const res = await fetch("/api/admin/server-data", { method: "DELETE" })
      if (res.ok) {
        const json = await res.json()
        serverCleared = Array.isArray(json.cleared) ? json.cleared.length : 0
      }
    } catch { /* best-effort */ }
    // Tell every open tab to forget its localStorage cache (engine + company
    // data sync hooks listen for this and refetch from the now-empty server).
    try {
      window.dispatchEvent(new Event("arp:storage"))
      // Also bump a broadcast key so OTHER tabs (real `storage` event only
      // fires cross-tab when localStorage changes — toggling this key does it).
      localStorage.setItem("arp_global_clear_broadcast", String(Date.now()))
    } catch {}
    logAuditEvent({ actor: actorName, actorEmail, action: "database_clear", targetId: "", targetTitle: "Clear All Data", module: "database", details: `Wiped all data — ${cleared} browser stores + ${serverCleared} server files cleared` })
    setShowClearAllConfirm(false)
    setClearAllConfirmText("")
    setModuleCounts(Object.fromEntries(REQUEST_MODULES.map(({ id }) => [id, 0])))
    setClearAllStatus({
      type: "success",
      message: `All data cleared — ${cleared} browser store${cleared !== 1 ? "s" : ""}` +
               (serverCleared > 0 ? ` + ${serverCleared} server file${serverCleared !== 1 ? "s" : ""}` : "") +
               ". User accounts and roles are preserved. Other open tabs will sync on focus.",
    })
  }

  // ── Clear Module ──────────────────────────────────────────────────────────
  async function handleClearModule(moduleId: string) {
    await beginProtectedDatabaseAction("purge", () => performClearModule(moduleId))
  }

  async function performClearModule(moduleId: string) {
    // Wipe both browser cache AND the server-side store so the next
    // sync doesn't immediately repopulate the cleared rows.
    const definition = REQUEST_MODULES.find((module) => module.id === moduleId)
    if (!definition) return
    const removedLocal = clearModuleRequests(definition)
    let serverRemoved = 0
    try {
      const params = new URLSearchParams({ module: definition.storageModule })
      if (definition.subtype) params.set("requestType", definition.subtype)
      const res = await fetch(`/api/requests?${params}`, { method: "DELETE" })
      if (res.ok) {
        const json = await res.json()
        serverRemoved = typeof json.removed === "number" ? json.removed : 0
      }
    } catch { /* best-effort */ }
    // Tell every open tab to invalidate its cache and pull fresh.
    try {
      window.dispatchEvent(new Event("arp:storage"))
      localStorage.setItem("arp_global_clear_broadcast", String(Date.now()))
    } catch {}
    const label = definition.label
    const removed = Math.max(removedLocal, serverRemoved)
    setModuleCounts((previous) => ({ ...previous, [moduleId]: 0 }))
    logAuditEvent({ actor: actorName, actorEmail, action: "database_clear", targetId: moduleId, targetTitle: `Clear Module: ${label}`, module: "database", details: `${removed} ${label} request${removed !== 1 ? "s" : ""} permanently deleted` })
    setConfirmModule(null)
    setModuleStatus({ type: "success", message: `${label} data cleared — ${removed} request${removed !== 1 ? "s" : ""} removed from the server and every browser.` })
  }

  // ── Clear Store ───────────────────────────────────────────────────────────
  async function handleClearStore(key: string) {
    await beginProtectedDatabaseAction("purge", () => performClearStore(key))
  }

  async function performClearStore(key: string) {
    // Each shared store (requests, comments, feedback, company-data) needs
    // its corresponding server file wiped — otherwise the sync hooks just
    // repopulate the local cache from the still-full server on next tick.
    try {
      const feedbackFunction = FUNCTION_FEEDBACK_STORES.find((store) => store.key === key)?.functionId
      const notificationFunction = FUNCTION_NOTIFICATION_STORES.find((store) => store.key === key)?.functionId
      if (feedbackFunction) {
        const response = await fetch(`/api/feedback/responses?function=${feedbackFunction}`, { method: "DELETE" })
        if (!response.ok) throw new Error(await response.text())
        clearFeedbackCacheForFunction(feedbackFunction)
      } else if (notificationFunction) {
        const response = await fetch(`/api/notifications/inapp?function=${notificationFunction}`, { method: "DELETE" })
        if (!response.ok) throw new Error(await response.text())
        clearNotificationCacheForFunction(notificationFunction)
      } else if (key === "arp_requests") {
        await fetch("/api/requests", { method: "DELETE" })
      } else if (key === "feedback_surveys" || key === "feedback_responses") {
        await fetch("/api/feedback/responses", { method: "DELETE" })
      } else if (key === "arp_company_data" || key === "arp_company_data_buchi") {
        // Reset to the canonical empty shape so dropdowns just show empty.
        const company = key.endsWith("_buchi") ? "buchi" : "siware"
        await fetch(`/api/company-data?company=${company}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            suppliers: [], cost_centers: [], managers: [], authorized_managers: [], travel_expense_descriptions: [],
            carriers: [], departments: [], sectors: [],
          }),
        })
      }
    } catch {
      setStoreStatus({ type: "error", message: "Failed to clear server-side data." })
      setConfirmStore(null)
      return
    }
    // Function feedback is filtered above; regular stores are removed in full.
    if (!key.startsWith("feedback:") && !key.startsWith("notifications:")) {
      try { localStorage.removeItem(key) } catch {}
    }
    try {
      window.dispatchEvent(new Event("arp:storage"))
      localStorage.setItem("arp_global_clear_broadcast", String(Date.now()))
    } catch {}
    const label = FUNCTION_FEEDBACK_STORES.find((store) => store.key === key)?.label
      ?? FUNCTION_NOTIFICATION_STORES.find((store) => store.key === key)?.label
      ?? STORE_BY_KEY[key]?.label
      ?? key
    if (key === "arp_requests") {
      setModuleCounts(Object.fromEntries(REQUEST_MODULES.map(({ id }) => [id, 0])))
    }
    logAuditEvent({ actor: actorName, actorEmail, action: "database_clear", targetId: key, targetTitle: `Clear Store: ${label}`, module: "database", details: `"${label}" store cleared (browser + server)` })
    setConfirmStore(null)
    setStoreStatus({ type: "success", message: `${label} cleared on the server and in every browser.` })
  }

  // ── Clear Server File ─────────────────────────────────────────────────────
  async function handleClearServerStore(key: string) {
    await beginProtectedDatabaseAction("purge", () => performClearServerStore(key))
  }

  async function performClearServerStore(key: string) {
    setServerStoreStatus({ type: "idle", message: "" })
    const store = SERVER_FILE_STORES.find((s) => s.key === key)
    const label = store?.label ?? key
    try {
      if (key === "server:requests") {
        await fetch("/api/requests", { method: "DELETE" })
        try { localStorage.removeItem("arp_requests") } catch {}
        setModuleCounts(Object.fromEntries(REQUEST_MODULES.map(({ id }) => [id, 0])))
      } else if (key === "server:comments") {
        await fetch("/api/admin/server-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: { "comments.json": {} } }),
        })
      } else if (key === "server:feedback") {
        await fetch("/api/feedback/responses", { method: "DELETE" })
        try { localStorage.removeItem("feedback_surveys"); localStorage.removeItem("feedback_responses") } catch {}
      } else if (key === "server:announcements") {
        await fetch("/api/admin/server-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: { "announcements.json": { sent: [], drafts: [], templates: [] } } }),
        })
      } else if (key === "server:company-data") {
        const empty = { suppliers: [], cost_centers: [], managers: [], authorized_managers: [], travel_expense_descriptions: [], carriers: [], departments: [], sectors: [] }
        await fetch("/api/company-data?company=siware", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(empty),
        })
        try { localStorage.removeItem("arp_company_data") } catch {}
      } else if (key === "server:company-data-buchi") {
        const empty = { suppliers: [], cost_centers: [], managers: [], authorized_managers: [], travel_expense_descriptions: [], carriers: [], departments: [], sectors: [] }
        await fetch("/api/company-data?company=buchi", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(empty),
        })
        try { localStorage.removeItem("arp_company_data_buchi") } catch {}
      } else if (key === "server:platform-settings") {
        await fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
        try { localStorage.removeItem("arp_platform_settings") } catch {}
      } else if (key === "server:email-config") {
        await fetch("/api/admin/server-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: { "email-config.json": {} } }),
        })
      } else if (key === "server:user-feedback") {
        await fetch("/api/feedback/user-feedback", { method: "DELETE" })
      } else if (SERVER_CLEAR_FILE_BY_KEY[key]) {
        const response = await fetch(`/api/admin/server-data?file=${encodeURIComponent(SERVER_CLEAR_FILE_BY_KEY[key])}`, {
          method: "DELETE",
        })
        if (!response.ok) throw new Error(await response.text())
      }
      try {
        window.dispatchEvent(new Event("arp:storage"))
        localStorage.setItem("arp_global_clear_broadcast", String(Date.now()))
      } catch {}
      logAuditEvent({ actor: actorName, actorEmail, action: "database_clear", targetId: key, targetTitle: `Clear Server File: ${label}`, module: "database", details: `Server file "${label}" cleared` })
      setConfirmServerStore(null)
      setServerStoreStatus({ type: "success", message: `${label} has been reset on the server.` })
    } catch (e: any) {
      setConfirmServerStore(null)
      setServerStoreStatus({ type: "error", message: `Failed to clear ${label}: ${e?.message}` })
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Database</h1>
        <p className="text-sm text-gray-500 mt-1">Backup, restore, and manage all system data — requests, tasks, feedback, and configurations</p>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-3 bg-blue-50 border border-blue-200 rounded-lg px-4 py-3">
        <Shield className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-sm text-blue-800">
          <p className="font-semibold">What is included in a backup?</p>
          <p className="mt-0.5 text-blue-700">Every store the app owns is captured automatically — browser data (requests, tasks, viewed comments, company data, platform settings, logos, theme) <strong>and</strong> server-side data for all Administration, HR, and Finance functions. That includes request and approval history, Finance SLA reminders, deleted requests, notifications, surveys, audit records, email settings, schedules, and uploaded supporting files. Download Backup creates a portable recovery archive; Synology Recovery Backup creates the verified off-device PostgreSQL and portal-data copy. Version 1.2 backups restore JSON data and attachment files together; old v1.0 and v1.1 files remain accepted. <strong>Team Requests</strong> is a filtered view of the request store (no separate data) — it is covered by the All Requests backup.</p>
        </div>
      </div>

      {/* ── Backup + Restore ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Backup */}
        <Card className="border shadow-sm">
          <CardHeader className="border-b bg-gray-50 rounded-t-lg">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-100 rounded-lg p-2"><Download className="h-5 w-5 text-emerald-700" /></div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Database Backup</CardTitle>
                <p className="text-xs text-gray-500 mt-0.5">Export a full snapshot of all system data</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: "All Requests", sub: "Administration, HR, Finance, approval history, and all modules" },
                ...NON_REQUEST_STORES.map((s) => ({ label: s.label, sub: s.description })),
                { label: "Any new stores", sub: "Auto-discovered at runtime" },
                { label: "Browser Data Snapshot", sub: "data/browser-data.json — tasks, notifications, audit log, logos, theme, viewed comments (synced on every backup)" },
                { label: "Server Requests", sub: "data/requests.json — every request from every user" },
                { label: "Server Comments", sub: "data/comments.json on the server" },
                { label: "Server Feedback Responses", sub: "data/feedback.json on the server" },
                { label: "Server Announcements", sub: "data/announcements.json — sent history, drafts, templates, and scheduled content" },
                { label: "Approval & Security Audit", sub: "Approval/rejection link use, decisions, IP/device metadata, and audit history" },
                { label: "Finance SLA & Recycle Bin", sub: "SLA reminders and recoverable deleted requests" },
                { label: "Uploaded Request Files", sub: "Supporting documents and attachment metadata are restored together" },
                { label: "Platform Operations", sub: "Email accounts, maintenance, notifications, schedules, notices, and surveys" },
                { label: "Server Company Data - Si-Ware", sub: "data/company-data.json — suppliers, cost centers, managers, departments, sectors, carriers" },
                { label: "Server Company Data - BUCHI", sub: "data/company-data-buchi.json — BUCHI suppliers, cost centers, managers, departments, sectors, carriers" },
                { label: "Users & Roles", sub: "data/users.json + data/roles.json (restored only if present in backup)" },
              ].map(({ label, sub }) => (
                <div key={label} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-xs font-medium text-gray-700">{label}</p>
                    <p className="text-xs text-gray-400 line-clamp-2">{sub}</p>
                  </div>
                </div>
              ))}
            </div>
            {lastBackupTime && (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Clock className="h-3.5 w-3.5" />Last backup: {fmt(lastBackupTime)}
              </div>
            )}
            <Button onClick={handleBackup} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
              <Download className="h-4 w-4 mr-2" />Download Backup
            </Button>
            <StatusAlert status={backupStatus} />
          </CardContent>
        </Card>

        {/* Restore */}
        <Card className="border shadow-sm">
          <CardHeader className="border-b bg-gray-50 rounded-t-lg">
            <div className="flex items-center gap-3">
              <div className="bg-amber-100 rounded-lg p-2"><Upload className="h-5 w-5 text-amber-700" /></div>
              <div>
                <CardTitle className="text-base font-semibold text-gray-900">Restore from Backup</CardTitle>
                <p className="text-xs text-gray-500 mt-0.5">Upload a backup file to restore all data</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-3 py-3">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">Restoring will overwrite all current data with the backup. This action cannot be undone. Download a fresh backup before restoring.</p>
            </div>
            <FileDropArea disabled={restoring}>
              <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleRestoreFile} />
              <div
                className="border-2 border-dashed border-gray-200 rounded-lg p-8 text-center cursor-pointer hover:border-amber-400 hover:bg-amber-50 transition-colors"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-600">Drop a backup file here or browse</p>
                <p className="text-xs text-gray-400 mt-1">JSON files only (.json)</p>
              </div>
            </FileDropArea>
            {restorePreview && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-semibold">Review backup before restore</p>
                <p className="mt-1 text-xs">Created: {fmt(restorePreview.createdAt)} · Version {restorePreview.version} · {Object.keys(restorePreview.data ?? {}).length} browser stores · {Object.keys(restorePreview.serverData ?? {}).length} server stores · {restorePreview.attachmentFiles?.length ?? 0} attachment files.</p>
                <div className="mt-3 flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setRestorePreview(null)}>Cancel</Button><Button type="button" size="sm" className="bg-amber-700 hover:bg-amber-800" disabled={restoring} onClick={confirmRestore}>Create safety snapshot & restore</Button></div>
              </div>
            )}
            <Button onClick={() => fileInputRef.current?.click()} disabled={restoring} className="w-full bg-amber-600 hover:bg-amber-700 text-white">
              <Upload className="h-4 w-4 mr-2" />{restoring ? "Restoring..." : "Choose Backup File"}
            </Button>
            <StatusAlert status={restoreStatus} />
          </CardContent>
        </Card>
      </div>

      {/* Import requests */}
      <Card className="border border-blue-200 shadow-sm">
        <CardHeader className="border-b bg-blue-50 rounded-t-lg">
          <div className="flex items-center gap-3">
            <div className="bg-blue-100 rounded-lg p-2"><Upload className="h-5 w-5 text-blue-700" /></div>
            <div>
              <CardTitle className="text-base font-semibold text-blue-900">Import Requests</CardTitle>
              <p className="text-xs text-blue-600 mt-0.5">Select a module or page, then import one request or multiple request records</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <div className="space-y-2">
              <label htmlFor="import-request-module" className="text-sm font-medium text-gray-700">
                Module / page
              </label>
              <select
                id="import-request-module"
                value={importModule}
                onChange={(event) => {
                  setImportModule(event.target.value)
                  setImportStatus({ type: "idle", message: "" })
                }}
                disabled={importingRequests}
                className="h-10 w-full rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
              >
                {REQUEST_MODULES.map(({ id, label }) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </div>
            <FileDropArea disabled={importingRequests}>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleImportRequests}
              />
              <Button
                onClick={() => importInputRef.current?.click()}
                disabled={importingRequests}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Upload className="h-4 w-4 mr-2" />
                {importingRequests ? "Importing..." : "Import Request JSON"}
              </Button>
            </FileDropArea>
          </div>


          <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-3">
            <Shield className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-xs text-blue-800">
              The file may contain one request object or an array of requests. Every record must belong to the selected module. Request IDs are never overwritten: if any ID is already live, repeated in the file, or present in the recycle bin, the entire import is rejected and no records are added.
            </p>
          </div>

          <StatusAlert status={importStatus} />
        </CardContent>
      </Card>

      {/* ── Deleted Requests (Recycle Bin) ── */}
      <Card className="border border-green-200 shadow-sm">
        <CardHeader className="border-b bg-green-50 rounded-t-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-green-100 rounded-lg p-2"><RotateCcw className="h-5 w-5 text-green-700" /></div>
              <div>
                <CardTitle className="text-base font-semibold text-green-900">Deleted Requests</CardTitle>
                <p className="text-xs text-green-600 mt-0.5">Restore accidentally deleted requests or purge them permanently — up to 200 entries kept</p>
              </div>
            </div>
            {deletedRequests.length > 0 && (
              !showPurgeAllConfirm ? (
                <Button
                  onClick={() => { setDeletedStatus({ type: "idle", message: "" }); setPurgeAllConfirmText(""); setShowPurgeAllConfirm(true) }}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs"
                  size="sm"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1.5" />Purge All ({deletedRequests.length})
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button onClick={() => { setShowPurgeAllConfirm(false); setPurgeAllConfirmText("") }} variant="outline" size="sm">Cancel</Button>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={purgeAllConfirmText}
                      onChange={(e) => setPurgeAllConfirmText(e.target.value)}
                      placeholder="Type CLEAR"
                      className="w-28 px-2 py-1 text-xs font-mono text-center rounded-md border-2 border-red-300 focus:border-red-500 focus:outline-none bg-white"
                    />
                    <Button
                      onClick={handlePurgeAll}
                      disabled={purgeAllConfirmText.trim() !== "CLEAR"}
                      className="bg-red-600 hover:bg-red-700 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                      size="sm"
                    >
                      Purge All
                    </Button>
                  </div>
                </div>
              )
            )}
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-4">

          {deletedRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3 text-gray-400">
              <CheckCircle2 className="h-10 w-10 text-green-300" />
              <p className="text-sm font-medium">No deleted requests</p>
              <p className="text-xs text-gray-400">Requests you delete will appear here for recovery</p>
            </div>
          ) : (
            <div className="rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-800 text-white">
                  <tr>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Request ID</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Title</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Function</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Module</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Company</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Status at Deletion</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Deleted At</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider">Deleted By</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider bg-slate-800">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {deletedRequests.map((entry, idx) => {
                    const mod = getRequestModuleDefinition(entry.request)
                    const functionId = functionForModule(entry.request.module)
                    const functionLabel = FUNCTION_TEAM_ROLE[functionId]
                    const companyName = entry.request.companyName
                      ?? getRequestCompany(entry.request.module, entry.request.requesterEmail)?.name
                      ?? "—"
                    const isPurgingThis = confirmPurgeId === entry.request.id
                    return (
                      <tr key={entry.request.id} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50/60"}>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600 whitespace-nowrap">{entry.request.id}</td>
                        <td className="px-4 py-3 text-sm font-medium text-gray-800 max-w-[200px] truncate" title={entry.request.title}>
                          {entry.request.title}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                            functionId === "finance"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : functionId === "hr"
                                ? "border-teal-200 bg-teal-50 text-teal-700"
                                : "border-blue-200 bg-blue-50 text-blue-700"
                          }`}>
                            {functionLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {mod ? (
                            <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${mod.bg} ${mod.color} ${mod.border}`}>
                              <mod.icon className="h-3 w-3" />{mod.label}
                            </span>
                          ) : (
                            <span className="text-xs text-gray-400">{entry.request.module}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${
                            companyName === "BUCHI"
                              ? "border-green-200 bg-green-50 text-green-700"
                              : companyName === "Si-Ware Systems"
                                ? "border-blue-200 bg-blue-50 text-blue-700"
                                : "border-gray-200 bg-gray-50 text-gray-500"
                          }`}>
                            {companyName}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="text-xs text-gray-600 capitalize">{entry.request.status.replace(/_/g, " ")}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{fmtDateTime(entry.deletedAt)}</td>
                        <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">{entry.deletedBy}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {!isPurgingThis ? (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleRestore(entry.request.id)}
                                className="text-xs font-medium bg-green-600 hover:bg-green-700 text-white rounded-lg px-2.5 py-1.5 transition-colors"
                              >
                                Restore
                              </button>
                              <button
                                onClick={() => { setConfirmPurgeId(entry.request.id); setDeletedStatus({ type: "idle", message: "" }) }}
                                className="text-xs font-medium border border-red-200 text-red-600 hover:bg-red-50 hover:border-red-400 rounded-lg px-2.5 py-1.5 transition-colors"
                              >
                                Purge
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-red-700 font-semibold">Permanently delete?</span>
                              <button
                                onClick={() => setConfirmPurgeId(null)}
                                className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-gray-50 font-medium text-gray-600 transition-colors"
                              >
                                No
                              </button>
                              <button
                                onClick={() => handlePurgeOne(entry.request.id)}
                                className="text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg px-2.5 py-1.5 font-medium transition-colors"
                              >
                                Yes, Purge
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          <StatusAlert status={deletedStatus} />
        </CardContent>
      </Card>

      {/* ── Clear Data ── */}
      <Card className="border border-red-200 shadow-sm">
        <CardHeader className="border-b bg-red-50 rounded-t-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-red-100 rounded-lg p-2"><Trash2 className="h-5 w-5 text-red-700" /></div>
              <div>
                <CardTitle className="text-base font-semibold text-red-900">Clear Data</CardTitle>
                <p className="text-xs text-red-500 mt-0.5">Permanently remove data by module or data type — user accounts are never affected</p>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-6">

          {/* Warning */}
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            <p className="text-xs text-red-800">All clear operations are permanent and cannot be undone. <strong>Download a backup first.</strong> User accounts are not affected by any clear action.</p>
          </div>

          {/* ── Section: Clear by Module ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-2">Clear by Module</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>
            <p className="text-xs text-gray-500">Remove all requests for a specific module while keeping other modules untouched.</p>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {REQUEST_MODULES.map(({ id, label, icon: Icon, color, bg, border }) => {
                const count = moduleCounts[id] ?? 0
                const isConfirming = confirmModule === id
                return (
                  <div key={id} className={`rounded-xl border-2 p-4 transition-all ${isConfirming ? "border-red-400 bg-red-50" : `${border} ${bg}`}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <div className={`rounded-lg p-1.5 bg-white border ${border}`}>
                        <Icon className={`h-4 w-4 ${color}`} />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-gray-800">{label}</p>
                        <p className="text-xs text-gray-400">
                          {moduleCountsLoading ? "Loading..." : `${count} record${count !== 1 ? "s" : ""}`}
                        </p>
                      </div>
                    </div>

                    {!isConfirming ? (
                      <button
                        onClick={() => { setConfirmModule(id); setModuleStatus({ type: "idle", message: "" }) }}
                        className="w-full flex items-center justify-between text-xs font-medium text-red-600 hover:text-red-800 border border-red-200 hover:border-red-400 rounded-lg px-3 py-2 bg-white hover:bg-red-50 transition-colors"
                      >
                        <span>Clear {label} Data</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-red-700 text-center">Delete {count} record{count !== 1 ? "s" : ""}?</p>
                        <div className="flex gap-2">
                          <button onClick={() => setConfirmModule(null)} className="flex-1 text-xs border border-gray-300 rounded-lg py-1.5 bg-white hover:bg-gray-50 font-medium text-gray-600 transition-colors">
                            Cancel
                          </button>
                          <button onClick={() => handleClearModule(id)} className="flex-1 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg py-1.5 font-medium transition-colors">
                            Confirm
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <StatusAlert status={moduleStatus} />
          </div>

          {/* ── Section: Clear by Data Type ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-2">Clear by Data Type</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>
            <p className="text-xs text-gray-500">Function-scoped content is kept separate from shared portal data, so clearing one team never removes another team’s feedback.</p>

            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 overflow-hidden">
              {[...FUNCTION_FEEDBACK_STORES, ...FUNCTION_NOTIFICATION_STORES, ...SHARED_STORES].map(({ key, label, description, icon: Icon, color, bg, border }, index) => {
                const isConfirming = confirmStore === key
                return (
                  <Fragment key={key}>
                  {index === 0 && <div className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Function-specific content</div>}
                  {index === FUNCTION_FEEDBACK_STORES.length + FUNCTION_NOTIFICATION_STORES.length && <div className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Shared portal content</div>}
                  <div className={`flex items-center gap-4 px-4 py-3.5 transition-colors ${isConfirming ? "bg-red-50" : "bg-white hover:bg-gray-50"}`}>
                    <div className={`rounded-lg p-2 ${bg} border ${border} shrink-0`}>
                      <Icon className={`h-4 w-4 ${color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800">{label}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{description}</p>
                      <p className="font-mono text-xs text-gray-300 mt-0.5">{key}</p>
                    </div>
                    <div className="shrink-0">
                      {!isConfirming ? (
                        <button
                          onClick={() => { setConfirmStore(key); setStoreStatus({ type: "idle", message: "" }) }}
                          className="flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-800 border border-red-200 hover:border-red-400 rounded-lg px-3 py-1.5 bg-white hover:bg-red-50 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />Clear
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-red-700 font-semibold">Sure?</p>
                          <button onClick={() => setConfirmStore(null)} className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-gray-50 font-medium text-gray-600 transition-colors">
                            No
                          </button>
                          <button onClick={() => handleClearStore(key)} className="text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg px-2.5 py-1.5 font-medium transition-colors">
                            Yes, Clear
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                  </Fragment>
                )
              })}
            </div>
            <StatusAlert status={storeStatus} />
          </div>

          {/* ── Section: Clear Server Data ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-2">Clear Server-Side Data</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>
            <p className="text-xs text-gray-500">Reset individual server-side data files in <code className="bg-gray-100 px-1 rounded text-[11px]">/app/data/</code>. These exist on the server independently of browser storage.</p>

            <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 overflow-hidden">
              {SERVER_FILE_STORES.map(({ key, label, description, icon: Icon, color, bg, border }) => {
                const isConfirming = confirmServerStore === key
                return (
                  <div key={key} className={`flex items-center gap-4 px-4 py-3.5 transition-colors ${isConfirming ? "bg-red-50" : "bg-white hover:bg-gray-50"}`}>
                    <div className={`rounded-lg p-2 ${bg} border ${border} shrink-0`}>
                      <Icon className={`h-4 w-4 ${color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800">{label}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{description}</p>
                    </div>
                    <div className="shrink-0">
                      {!isConfirming ? (
                        <button
                          onClick={() => { setConfirmServerStore(key); setServerStoreStatus({ type: "idle", message: "" }) }}
                          className="flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-800 border border-red-200 hover:border-red-400 rounded-lg px-3 py-1.5 bg-white hover:bg-red-50 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />Clear
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-red-700 font-semibold">Sure?</p>
                          <button onClick={() => setConfirmServerStore(null)} className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white hover:bg-gray-50 font-medium text-gray-600 transition-colors">
                            No
                          </button>
                          <button onClick={() => handleClearServerStore(key)} className="text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg px-2.5 py-1.5 font-medium transition-colors">
                            Yes, Clear
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            <StatusAlert status={serverStoreStatus} />
          </div>

          {/* ── Section: Clear All ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-2">Clear Everything</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>

            {!showClearAllConfirm ? (
              <button
                onClick={() => { setClearAllStatus({ type: "idle", message: "" }); setClearAllConfirmText(""); setShowClearAllConfirm(true) }}
                className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-3 text-sm font-semibold transition-colors"
              >
                <Trash2 className="h-4 w-4" />Clear All Data — All Modules &amp; Stores
              </button>
            ) : (
              <div className="border-2 border-red-300 rounded-xl p-4 bg-red-50 dark:bg-red-950/20 dark:border-red-900 space-y-3">
                <p className="text-sm font-bold text-red-900 dark:text-red-200 text-center">
                  This will permanently wipe all requests, comments, feedback, and company-data lookups on the server, plus every browser cache. User accounts and roles are preserved.
                </p>
                <p className="text-xs text-red-700 dark:text-red-300 text-center">
                  Type <span className="font-mono font-bold bg-red-100 dark:bg-red-900/40 px-1.5 py-0.5 rounded">CLEAR</span> below to confirm.
                </p>
                <input
                  type="text"
                  value={clearAllConfirmText}
                  onChange={(e) => setClearAllConfirmText(e.target.value)}
                  placeholder="Type CLEAR to confirm"
                  autoFocus
                  className="w-full px-3 py-2 text-sm font-mono text-center rounded-md border-2 border-red-300 focus:border-red-500 focus:outline-none bg-white dark:bg-slate-900"
                />
                <div className="flex gap-3">
                  <Button onClick={() => { setShowClearAllConfirm(false); setClearAllConfirmText("") }} variant="outline" className="flex-1 border-gray-300">Cancel</Button>
                  <Button
                    onClick={handleClearAll}
                    disabled={clearAllConfirmText.trim() !== "CLEAR"}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />Yes, Clear Everything
                  </Button>
                </div>
              </div>
            )}
            <StatusAlert status={clearAllStatus} />
          </div>

          {/* ── Section: System Controls (Maintenance + Force sign-out) ── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-px flex-1 bg-gray-100" />
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-widest px-2">System Controls</span>
              <div className="h-px flex-1 bg-gray-100" />
            </div>

            {/* Maintenance mode card */}
            <div className={`rounded-xl border-2 p-4 space-y-3 ${maintenance ? "border-amber-300 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-900" : "border-gray-200 bg-white dark:bg-slate-900 dark:border-slate-800"}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${maintenance ? "bg-amber-200 text-amber-800" : "bg-amber-100 text-amber-700"}`}>
                    <Power className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-900 dark:text-gray-100">Maintenance Mode</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {maintenance
                        ? "ON — all non-admin users see a maintenance page."
                        : "OFF — the app is open to everyone."}
                    </p>
                  </div>
                </div>
                <Button
                  onClick={() => toggleMaintenance(!maintenance)}
                  className={maintenance ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-amber-600 hover:bg-amber-700 text-white"}
                >
                  {maintenance ? "Turn OFF" : "Turn ON"}
                </Button>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Message shown to users</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="We're doing maintenance — we'll be right back."
                    className="flex-1 px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <Button onClick={saveMaintenanceMessage} variant="outline" size="sm">Save message</Button>
                </div>
              </div>
              <StatusAlert status={maintenanceStatus} />
            </div>

            {/* Scheduled Maintenance Announcement card */}
            <div className="rounded-xl border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-950/30 flex items-center justify-center text-blue-700 dark:text-blue-300">
                    <CalendarClock className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-900 dark:text-gray-100">Scheduled Maintenance Notice</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Announce upcoming maintenance to all users (shows for 72 hours before start time)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (scheduledMaintenanceEnabled) {
                      // Turn OFF - disable scheduled maintenance
                      void (async () => {
                        try {
                          const res = await fetch("/api/admin/maintenance", {
                            method: "PUT",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              scheduledMaintenance: {
                                enabled: false,
                                startTime: scheduledMaintenanceStart,
                                endTime: scheduledMaintenanceEnd,
                                announcementMessage: scheduledMaintenanceMessage,
                              },
                            }),
                          })
                          if (res.ok) {
                            setScheduledMaintenanceEnabled(false)
                            setShowScheduledMaintenanceForm(false)
                            setScheduledMaintenanceStatus({ type: "success", message: "Scheduled maintenance disabled." })
                            setTimeout(() => setScheduledMaintenanceStatus({ type: "idle", message: "" }), 3000)
                          }
                        } catch (error) {
                          setScheduledMaintenanceStatus({ type: "error", message: "Failed to disable maintenance" })
                        }
                      })()
                    } else {
                      // Turn ON - show form
                      setScheduledMaintenanceEnabled(true)
                      setShowScheduledMaintenanceForm(true)
                    }
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${scheduledMaintenanceEnabled ? "bg-blue-600" : "bg-gray-300"}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${scheduledMaintenanceEnabled ? "translate-x-6" : "translate-x-1"}`} />
                </button>
              </div>

              {showScheduledMaintenanceForm && (
                <div className="space-y-3 border-t pt-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Announcement Message</label>
                    <textarea
                      value={scheduledMaintenanceMessage}
                      onChange={(e) => setScheduledMaintenanceMessage(e.target.value)}
                      placeholder="e.g., We have scheduled maintenance on..."
                      rows={2}
                      className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">Start Date & Time</label>
                      <input
                        type="datetime-local"
                        value={scheduledMaintenanceStart}
                        onChange={(e) => setScheduledMaintenanceStart(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">End Date & Time</label>
                      <input
                        type="datetime-local"
                        value={scheduledMaintenanceEnd}
                        onChange={(e) => setScheduledMaintenanceEnd(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button onClick={saveScheduledMaintenance} className="bg-blue-600 hover:bg-blue-700 text-white">
                      <Save className="h-4 w-4 mr-2" />
                      Schedule Announcement
                    </Button>
                    <Button
                      onClick={() => setShowScheduledMaintenanceForm(false)}
                      variant="outline"
                      size="sm"
                    >
                      Cancel
                    </Button>
                  </div>
                  <StatusAlert status={scheduledMaintenanceStatus} />
                </div>
              )}
            </div>

            {/* Force sign-out card */}
            <div className="rounded-xl border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-red-100 dark:bg-red-950/30 flex items-center justify-center text-red-700 dark:text-red-300">
                    <LogOut className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-900 dark:text-gray-100">Force sign-out all users</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Invalidates every existing session. Everyone (including you) will be redirected to login on their next request.
                    </p>
                  </div>
                </div>
                {!showSignoutConfirm ? (
                  <Button onClick={() => { setSignoutStatus({ type: "idle", message: "" }); setShowSignoutConfirm(true) }} className="bg-red-600 hover:bg-red-700 text-white">
                    Sign out everyone
                  </Button>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={() => setShowSignoutConfirm(false)} variant="outline" size="sm">Cancel</Button>
                    <Button onClick={forceSignoutAll} className="bg-red-600 hover:bg-red-700 text-white" size="sm">Confirm</Button>
                  </div>
                )}
              </div>
              <StatusAlert status={signoutStatus} />
            </div>

            {/* Recover Attachments card */}
            <div className="rounded-xl border-2 border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-950/30 flex items-center justify-center text-blue-700 dark:text-blue-300">
                    <Wrench className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-gray-900 dark:text-gray-100">Recover Missing Attachments</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Scans the attachments folder on disk and registers any files not yet in the metadata store. Use this if attachments exist on disk but don't appear in the portal.
                    </p>
                  </div>
                </div>
                <Button
                  onClick={recoverAttachments}
                  disabled={recoverStatus.type === "idle" && false}
                  className="bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                >
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Recover
                </Button>
              </div>
              <StatusAlert status={recoverStatus} />
            </div>
          </div>

        </CardContent>
      </Card>

      <Card className="border border-cyan-200 shadow-sm">
        <CardHeader className="border-b border-cyan-100 bg-cyan-50/60 rounded-t-lg">
          <div className="flex items-center gap-3">
            <div className="bg-cyan-100 rounded-lg p-2"><HardDrive className="h-5 w-5 text-cyan-800" /></div>
            <div>
              <CardTitle className="text-base font-semibold text-gray-900">Synology Recovery Backup</CardTitle>
              <p className="text-xs text-gray-600 mt-0.5">A complete off-device copy of portal data plus a PostgreSQL recovery dump.</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-5">
          {!synologyBackup ? (
            <p className="text-sm text-gray-500">Loading Synology backup settings…</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-4">
                <div>
                  <p className="text-sm font-semibold text-gray-800">Enable Synology Recovery Backup</p>
                  <p className="mt-0.5 text-xs text-gray-500">The backup host service checks this setting every five minutes. It runs independently of your browser session.</p>
                </div>
                <button
                  type="button"
                  aria-label="Enable Synology recovery backup"
                  onClick={() => updateSynologyBackup({ enabled: !synologyBackup.enabled })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none ${synologyBackup.enabled ? "bg-cyan-700" : "bg-gray-300"}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${synologyBackup.enabled ? "translate-x-6" : "translate-x-1"}`} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-medium text-gray-700">Synology destination (Windows UNC or Ubuntu mounted path)</label>
                  <input
                    value={synologyBackup.nasRoot}
                    onChange={(event) => updateSynologyBackup({ nasRoot: event.target.value })}
                    placeholder="\\\\server\\shared-folder\\Company Portal or /mnt/company-portal-synology/Company Portal"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 font-mono text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700"
                  />
                  <p className="text-xs text-gray-500">Credentials remain on the host (Windows Credential Manager or protected Ubuntu credential file) and are never stored in the portal.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-700">Backup frequency</label>
                  <select
                    value={synologyBackup.scheduleFrequency}
                    onChange={(event) => updateSynologyBackup({ scheduleFrequency: event.target.value as SynologyBackupConfig["scheduleFrequency"] })}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                  <p className="text-xs text-gray-500">The host checks the saved schedule every five minutes.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-700">Backup time</label>
                  <input
                    type="time"
                    step={300}
                    value={synologyBackup.scheduleTime}
                    onChange={(event) => updateSynologyBackup({ scheduleTime: event.target.value })}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700"
                  />
                  <p className="text-xs text-gray-500">Use a 5-minute interval; portal time zone: Africa/Cairo.</p>
                </div>
                {synologyBackup.scheduleFrequency === "weekly" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-700">Day of week</label>
                    <select value={synologyBackup.scheduleWeekday} onChange={(event) => updateSynologyBackup({ scheduleWeekday: Number(event.target.value) })} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700">
                      {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((day, index) => <option key={day} value={index}>{day}</option>)}
                    </select>
                  </div>
                )}
                {(synologyBackup.scheduleFrequency === "monthly" || synologyBackup.scheduleFrequency === "yearly") && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-700">Day of month</label>
                    <input type="number" min={1} max={31} value={synologyBackup.scheduleDay} onChange={(event) => updateSynologyBackup({ scheduleDay: Number(event.target.value) })} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700" />
                    <p className="text-xs text-gray-500">Uses the last day when the month is shorter.</p>
                  </div>
                )}
                {synologyBackup.scheduleFrequency === "yearly" && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-gray-700">Month</label>
                    <select value={synologyBackup.scheduleMonth} onChange={(event) => updateSynologyBackup({ scheduleMonth: Number(event.target.value) })} className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700">
                      {Array.from({ length: 12 }, (_, index) => new Date(2026, index, 1).toLocaleString("en", { month: "long" })).map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
                    </select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-700">Retention (days)</label>
                  <input
                    type="number"
                    min={30}
                    max={3650}
                    value={synologyBackup.retentionDays}
                    onChange={(event) => updateSynologyBackup({ retentionDays: Number(event.target.value) })}
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-cyan-700"
                  />
                  <p className="text-xs text-gray-500">Keeps recovery dumps, versioned data archives, and manifests for the selected period.</p>
                </div>
              </div>

              <label className="flex items-start gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                <input type="checkbox" checked={synologyBackup.pruneOldBackups} onChange={(event) => updateSynologyBackup({ pruneOldBackups: event.target.checked })} className="mt-0.5 h-4 w-4 accent-cyan-700" />
                <span><strong>Apply the retention policy on Synology</strong><br /><span className="text-xs text-gray-500">When enabled, matching old PostgreSQL dumps, versioned recovery archives, and manifests are removed. The live portal-data mirror is never deletion-mirrored to the NAS.</span></span>
              </label>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-sm font-semibold text-slate-900">Backup alert recipients</p>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600">Add one or more email addresses. Matching active portal users also receive an in-app alert; any valid address can receive the email.</p>
                <div className="mt-3 flex gap-2">
                  <input value={backupAlertRecipientInput} onChange={(event) => setBackupAlertRecipientInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addBackupAlertRecipient() } }} type="email" placeholder="name@company.com" className="h-10 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-cyan-700 focus:outline-none focus:ring-1 focus:ring-cyan-700" />
                  <Button type="button" onClick={addBackupAlertRecipient} variant="outline" className="border-cyan-300 text-cyan-900 hover:bg-cyan-50"><Plus className="mr-1 h-4 w-4" />Add</Button>
                </div>
                {synologyBackup.backupAlertRecipientEmails?.length ? <div className="mt-3 flex flex-wrap gap-2">{synologyBackup.backupAlertRecipientEmails.map((email) => <span key={email} className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-white py-1 pl-2 pr-1 text-xs font-medium text-slate-700"><span>{email}</span><button type="button" aria-label={`Remove ${email}`} onClick={() => updateSynologyBackup({ backupAlertRecipientEmails: synologyBackup.backupAlertRecipientEmails?.filter((value) => value !== email) ?? [] })} className="rounded-full p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X className="h-3.5 w-3.5" /></button></span>)}</div> : <p className="mt-3 text-xs text-amber-800">{synologyBackup.backupAlertRecipientEmails === null ? "Legacy mode: all active Full Access users receive alerts until you add and save addresses." : "No recipient emails selected. No backup-alert emails will be sent."}</p>}
                <p className="mt-3 text-xs text-slate-600">Save Synology settings to apply this delivery list.</p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" onClick={saveSynologyBackup} disabled={synologySaving} className="bg-cyan-700 text-white hover:bg-cyan-800">
                  {synologySaving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save Synology settings
                </Button>
                <Button type="button" variant="outline" onClick={requestSynologyBackup} disabled={synologySaving || !synologyBackup.enabled} className="border-cyan-300 text-cyan-800 hover:bg-cyan-50">
                  <HardDrive className="mr-2 h-4 w-4" />Queue backup now
                </Button>
              </div>
              <StatusAlert status={synologyStatus} />

              <div className={`rounded-lg border p-3 text-xs ${synologyBackup.lastAppliedScheduleUpdatedAt === synologyBackup.scheduleUpdatedAt ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                {synologyBackup.lastAppliedScheduleUpdatedAt === synologyBackup.scheduleUpdatedAt ? (
                  <><p className="font-semibold">Ubuntu host has applied these settings</p><p className="mt-1">Confirmed by the host: {synologyBackup.lastHostConfigAppliedAt ? fmt(synologyBackup.lastHostConfigAppliedAt) : "just now"}.</p></>
                ) : (
                  <><p className="font-semibold">Waiting for Ubuntu host confirmation</p><p className="mt-1">The portal saved this schedule. The host will acknowledge it on its next five-minute check.</p></>
                )}
              </div>

              {synologyRestoreStatus && (
                <div className={`rounded-lg border p-3 text-xs ${synologyRestoreStatus.status === "failed" ? "border-red-200 bg-red-50 text-red-900" : synologyRestoreStatus.status === "succeeded" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                  <p className="font-semibold">Synology restore: {synologyRestoreStatus.status.replaceAll("_", " ")}</p>
                  <p className="mt-1">{synologyRestoreStatus.message}</p>
                  {synologyRestoreStatus.safetyBackupManifest && <p className="mt-1 break-all font-mono text-[11px]">Safety point: {synologyRestoreStatus.safetyBackupManifest}</p>}
                </div>
              )}

              <div className={`rounded-lg border p-3 text-xs ${synologyBackup.lastFailureAt ? "border-red-200 bg-red-50 text-red-900" : synologyBackup.lastSuccessAt ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                {synologyBackup.lastFailureAt ? (
                  <><p className="font-semibold">Latest Synology backup failed</p><p className="mt-1">{synologyBackup.lastFailureMessage ?? "Review the backup host service and NAS connection."}</p><p className="mt-1">Failed: {fmt(synologyBackup.lastFailureAt)}</p></>
                ) : synologyBackup.lastSuccessAt ? (
                  <><p className="font-semibold">Synology recovery copy is current</p><p className="mt-1">Last successful sync: {fmt(synologyBackup.lastSuccessAt)}</p>{synologyBackup.lastPostgresDump && <p className="mt-1 break-all font-mono text-[11px]">Database: {synologyBackup.lastPostgresDump}</p>}</>
                ) : (
                  <><p className="font-semibold">Awaiting first tracked Synology backup</p><p className="mt-1">Save the settings, then choose “Queue backup now.” The host task records its result here.</p></>
                )}
              </div>

              <div className="rounded-lg border border-cyan-100 bg-white">
                <div className="flex items-center justify-between border-b border-cyan-100 bg-cyan-50/50 px-3 py-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-cyan-950">Verified Synology backups</p>
                  <span className="text-xs text-gray-500">Showing {Math.min(synologyHistoryVisibleCount, synologyHistory.length)} of {synologyHistory.length}</span>
                </div>
                {synologyHistory.length === 0 ? (
                  <p className="p-3 text-xs text-gray-500">No verified backup has been recorded by this version yet. The next successful queued or scheduled backup will appear here.</p>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {synologyHistory.slice(0, synologyHistoryVisibleCount).map((entry) => (
                      <div key={`${entry.createdAt}-${entry.postgresDump}`} className="p-3 text-xs text-gray-700">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-gray-900">{fmt(entry.createdAt)}</p>
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">Verified · {entry.trigger}</span>
                        </div>
                        <p className="mt-1 break-all font-mono text-[11px] text-gray-600">{entry.postgresDump}</p>
                        <p className="mt-1 text-gray-500">PostgreSQL dump: {(entry.postgresDumpBytes / 1024).toFixed(1)} KB · Attachments: {entry.sourceAttachmentCount ?? "–"} local / {entry.destinationAttachmentCount ?? "–"} on Synology</p>
                      </div>
                    ))}
                  </div>
                )}
                {synologyHistoryVisibleCount < synologyHistory.length && <div className="flex flex-wrap gap-2 border-t border-cyan-100 px-3 py-2"><Button type="button" size="sm" variant="outline" onClick={() => setSynologyHistoryVisibleCount((count) => Math.min(count + 8, synologyHistory.length))}>Show 8 more</Button><Button type="button" size="sm" variant="ghost" onClick={() => setSynologyHistoryVisibleCount(synologyHistory.length)}>Show all</Button></div>}
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-950">Restore a complete historical version</p>
                  <span className="text-xs text-amber-800">Showing {Math.min(synologyHistoryVisibleCount, synologyHistory.filter((entry) => Boolean(entry.dataArchive)).length)} of {synologyHistory.filter((entry) => Boolean(entry.dataArchive)).length}</span>
                </div>
                <p className="mt-1 text-xs text-amber-900">A restore always creates and verifies a new Synology safety backup first. Only entries with a versioned data archive can restore the database and attachments as one version.</p>
                <div className="mt-3 space-y-2">
                  {synologyHistory.filter((entry) => Boolean(entry.dataArchive)).slice(0, synologyHistoryVisibleCount).map((entry) => (
                    <div key={`restore-${entry.createdAt}-${entry.manifest}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-100 bg-white p-2 text-xs">
                      <div>
                        <p className="font-semibold text-gray-900">{fmt(entry.createdAt)}</p>
                        <p className="text-gray-600">Verified data archive: {((entry.dataArchiveBytes ?? 0) / 1024 / 1024).toFixed(1)} MB</p>
                      </div>
                      <Button type="button" size="sm" variant="outline" onClick={() => openSynologyRestore(entry)} disabled={synologyRestoreSubmitting} className="border-amber-300 text-amber-900 hover:bg-amber-50">
                        <RotateCcw className="mr-1 h-3.5 w-3.5" />Restore this version
                      </Button>
                    </div>
                  ))}
                  {synologyHistory.length > 0 && synologyHistory.every((entry) => !entry.dataArchive) && <p className="text-xs text-amber-900">Existing entries use the legacy format. Queue one new Synology backup after deploying this update; it will create the first restorable complete version.</p>}
                </div>
                {synologyHistoryVisibleCount < synologyHistory.filter((entry) => Boolean(entry.dataArchive)).length && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-amber-200 pt-3">
                    <Button type="button" size="sm" variant="outline" onClick={() => setSynologyHistoryVisibleCount((count) => Math.min(count + 8, synologyHistory.filter((entry) => Boolean(entry.dataArchive)).length))} className="border-amber-300 text-amber-900 hover:bg-amber-50">Show 8 more</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setSynologyHistoryVisibleCount(synologyHistory.filter((entry) => Boolean(entry.dataArchive)).length)} className="text-amber-900 hover:bg-amber-100">Show all</Button>
                  </div>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(restoreSynologyEntry)} onOpenChange={(open) => { if (!open && !synologyRestoreSubmitting) setRestoreSynologyEntry(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Restore a verified Synology version</DialogTitle>
            <DialogDescription>This replaces live portal data and PostgreSQL with the selected historical version. The host first creates and verifies a new complete Synology safety backup of the current portal, and automatically rolls back to it if this restore cannot be completed.</DialogDescription>
          </DialogHeader>
          {restoreSynologyEntry && (
            <div className="space-y-4 text-sm text-gray-700">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                <p className="font-semibold">Selected version: {fmt(restoreSynologyEntry.createdAt)}</p>
                <p className="mt-1 text-xs">The portal will be temporarily unavailable while the host restores and health-checks it. The fresh safety point is kept on Synology.</p>
              </div>
              <label className="flex items-start gap-3 text-xs">
                <input type="checkbox" checked={synologyRestoreAcknowledged} onChange={(event) => setSynologyRestoreAcknowledged(event.target.checked)} className="mt-0.5 h-4 w-4 accent-amber-700" />
                <span>I understand that the live portal will be replaced only after a fresh Synology safety backup has completed and passed verification.</span>
              </label>
              <div>
                <label className="text-xs font-medium text-gray-700">Type <code className="rounded bg-gray-100 px-1">RESTORE {restoreSynologyEntry.createdAt}</code> to confirm</label>
                <input value={synologyRestoreConfirm} onChange={(event) => setSynologyRestoreConfirm(event.target.value)} autoComplete="off" className="mt-1 h-10 w-full rounded-md border border-gray-300 px-3 font-mono text-xs" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRestoreSynologyEntry(null)} disabled={synologyRestoreSubmitting}>Cancel</Button>
            <Button type="button" onClick={() => void queueSynologyRestore()} disabled={!restoreSynologyEntry || !synologyRestoreAcknowledged || synologyRestoreConfirm !== `RESTORE ${restoreSynologyEntry.createdAt}` || synologyRestoreSubmitting} className="bg-amber-700 text-white hover:bg-amber-800">
              {synologyRestoreSubmitting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}Create safety backup, then restore
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore-drill tracking was removed at the administrator's request.
      <Card className="border-indigo-200">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-gray-900">Recovery Restore Drill</CardTitle>
          <p className="text-xs text-gray-500">Test a backup in a non-production environment, then record the result. A successful drill is due every 90 days.</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {restoreDrillHealth && (
            <div className={`rounded-lg border p-3 text-sm ${restoreDrillHealth.status === "current" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
              <p className="font-semibold">{restoreDrillHealth.label}</p>
              <p className="mt-1 text-xs">{restoreDrillHealth.message}</p>
              {restoreDrillHealth.latest && <p className="mt-2 text-xs">Latest: {fmt(restoreDrillHealth.latest.performedAt)} · {restoreDrillHealth.latest.environment} · {restoreDrillHealth.latest.backupReference}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={() => { setRestoreDrillStatus({ type: "idle", message: "" }); setShowRestoreDrill(true) }}>
              <CheckCircle2 className="mr-2 h-4 w-4" />Record completed drill
            </Button>
            {restoreDrills[0] && <span className="text-xs text-gray-500">Latest result: <strong className={restoreDrills[0].outcome === "passed" ? "text-emerald-700" : "text-red-700"}>{restoreDrills[0].outcome}</strong></span>}
          </div>
          <StatusAlert status={restoreDrillStatus} />
        </CardContent>
      </Card>

      <Dialog open={showRestoreDrill} onOpenChange={(open) => setShowRestoreDrill(open)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record restore drill</DialogTitle>
            <DialogDescription>Record this only after restoring the selected backup in a safe, non-production environment.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <input value={restoreDrillEnvironment} onChange={(event) => setRestoreDrillEnvironment(event.target.value)} placeholder="Test environment name, e.g. Synology recovery VM" className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm" />
            <input value={restoreDrillBackup} onChange={(event) => setRestoreDrillBackup(event.target.value)} placeholder="Backup filename or reference tested" className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm" />
            <select value={restoreDrillOutcome} onChange={(event) => setRestoreDrillOutcome(event.target.value as "passed" | "failed")} className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm">
              <option value="passed">Passed — data and attachments were verified</option>
              <option value="failed">Failed — recovery issue found</option>
            </select>
            <textarea value={restoreDrillNotes} onChange={(event) => setRestoreDrillNotes(event.target.value)} placeholder="Notes: time taken, checks performed, issues found" className="min-h-24 w-full rounded-md border border-gray-300 p-3 text-sm" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowRestoreDrill(false)}>Cancel</Button>
            <Button type="button" onClick={submitRestoreDrill}>Save drill result</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      */}
      <Dialog open={reauthAction !== null} onOpenChange={(open) => { if (!open) { pendingProtectedAction.current = null; setReauthAction(null); setReauthPassword(""); setReauthStatus({ type: "idle", message: "" }) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm your identity</DialogTitle>
            <DialogDescription>
              {reauthAction === "restore" ? "Restoring overwrites current portal data." : "Purging permanently removes portal data."} Reauthentication is valid for ten minutes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-800">Current portal password</label>
            <input type="password" autoComplete="current-password" value={reauthPassword} onChange={(event) => setReauthPassword(event.target.value)} className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm" />
            <p className="text-xs text-gray-500">For Google/corporate SSO accounts, sign out and sign in again, then choose “Verify recent SSO sign-in” within five minutes.</p>
            <StatusAlert status={reauthStatus} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={reauthSubmitting} onClick={() => void completeDatabaseReauth("sso")}>Verify recent SSO sign-in</Button>
            <Button type="button" disabled={reauthSubmitting || !reauthPassword} onClick={() => void completeDatabaseReauth("password")}>{reauthSubmitting ? "Verifying..." : "Verify & continue"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
