"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, Search, UserCircle2, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { MODULE_REGISTRY, type FunctionId } from "@/lib/functionRegistry"

interface AdminUser {
  id: string
  name: string
  email: string
  image?: string | null
  role?: string
}

interface AssigneeSelectProps {
  /** Currently assigned user's id (or null/undefined for "Unassigned"). */
  value: string | null | undefined
  /** Called with the picked user, or null when the assignee is cleared. */
  onChange: (assignee: AdminUser | null) => void
  /** Disable interaction (no permission, etc.). */
  disabled?: boolean
  /** Render in a compact pill style suitable for table cells. */
  compact?: boolean
  className?: string
  /** The stored request module determines which team can receive the assignment. */
  module: string
  assignedLabel?: string | null
}

// The function registry owns module-to-team routing. This prevents a new
// Finance or People module from falling back to the Administration pool.
// Administration's onboarding/offboarding module is also resolved through
// the registry, which correctly identifies Administration as its owner.
const FUNCTION_ASSIGNEE_ENDPOINT: Record<FunctionId, string> = {
  admin: "/api/users/admin-team",
  hr: "/api/users/hr-team",
  finance: "/api/users/finance-team",
}
const FUNCTION_TEAM_LABEL: Record<FunctionId, string> = {
  admin: "Administration Team",
  hr: "People Team",
  finance: "Finance Team",
}

function initials(name?: string, email?: string): string {
  const label = name || email || "?"
  return label
    .split(/[.\s@_-]+/)
    .filter(Boolean)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 2) || "?"
}

const assigneeCache = new Map<string, { list: AdminUser[]; at: number }>()
const CACHE_TTL = 60_000

async function fetchAssignees(endpoint: string): Promise<AdminUser[]> {
  const now = Date.now()
  const cached = assigneeCache.get(endpoint)
  if (cached && now - cached.at < CACHE_TTL) return cached.list
  try {
    const res = await fetch(endpoint)
    const json = await res.json()
    const list = Array.isArray(json?.data) ? json.data : []
    assigneeCache.set(endpoint, { list, at: now })
    return list
  } catch {
    return cached?.list ?? []
  }
}

export function AssigneeSelect({ value, onChange, disabled, compact, className, module, assignedLabel }: AssigneeSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [roster, setRoster] = useState<{ endpoint: string; list: AdminUser[] } | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const ownerFunction = MODULE_REGISTRY[module?.toLowerCase()]?.owner
  const endpoint = ownerFunction ? FUNCTION_ASSIGNEE_ENDPOINT[ownerFunction] : undefined
  const teamLabel = ownerFunction ? FUNCTION_TEAM_LABEL[ownerFunction] : ""
  const loaded = roster !== null && roster.endpoint === endpoint
  const members = useMemo(() => roster && roster.endpoint === endpoint ? roster.list : [], [roster, endpoint])

  useEffect(() => {
    let cancelled = false
    if (!endpoint) return
    fetchAssignees(endpoint).then((list) => {
      if (cancelled) return
      setRoster({ endpoint, list })
    })
    return () => { cancelled = true }
  }, [endpoint])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!wrapperRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  // Rendered via position: fixed at these viewport coordinates instead of
  // absolute-in-flow, so the panel escapes any ancestor's overflow clipping
  // (e.g. a horizontally-scrollable table) — same technique as the
  // Sidebar's collapsed-flyout. Recomputed every time the panel opens.
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; openUpward: boolean } | null>(null)
  const PANEL_WIDTH = 260
  const PANEL_HEIGHT_ESTIMATE = 260

  useEffect(() => {
    if (open) {
      setQuery("")
      setTimeout(() => inputRef.current?.focus(), 0)
      const rect = wrapperRef.current?.getBoundingClientRect()
      if (rect) {
        const openUpward = window.innerHeight - rect.bottom < PANEL_HEIGHT_ESTIMATE && rect.top > PANEL_HEIGHT_ESTIMATE
        const left = Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 8)
        setPanelPos({
          top: openUpward ? rect.top - 4 : rect.bottom + 4,
          left: Math.max(8, left),
          openUpward,
        })
      }
    } else {
      setPanelPos(null)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter((a) =>
      (a.name ?? "").toLowerCase().includes(q) || (a.email ?? "").toLowerCase().includes(q)
    )
  }, [members, query])

  const selected = members.find((member) => member.id === value)
  const label = value ? selected?.name || selected?.email || assignedLabel || "Assigned user" : "Unassigned"

  function pick(a: AdminUser | null) {
    onChange(a)
    setOpen(false)
  }

  const triggerClasses = compact
    ? "inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100"
    : "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <button
        type="button"
        disabled={disabled || !endpoint}
        onClick={() => !disabled && setOpen((o) => !o)}
        className={cn(triggerClasses, disabled && "cursor-not-allowed opacity-60")}
        title={selected?.email || label}
      >
        {selected ? (
          <>
            <Avatar className={compact ? "h-4 w-4" : "h-5 w-5"}>
              {selected.image && <AvatarImage src={selected.image} alt={selected.name} />}
              <AvatarFallback className="bg-blue-600 text-white text-[9px] font-semibold">
                {initials(selected.name, selected.email)}
              </AvatarFallback>
            </Avatar>
            <span className="truncate text-left flex-1">{selected.name || selected.email}</span>
          </>
        ) : (
          <>
            <UserCircle2 className={cn(compact ? "h-3.5 w-3.5" : "h-4 w-4", "opacity-60")} />
            <span className={cn("truncate text-left flex-1", !compact && "text-muted-foreground")}>{label}</span>
          </>
        )}
        {!disabled && <ChevronDown className={cn(compact ? "h-3 w-3" : "h-4 w-4", "opacity-50 flex-shrink-0")} />}
      </button>

      {open && endpoint && panelPos && createPortal(
        <div
          ref={panelRef}
          style={{
            position: "fixed",
            top: panelPos.openUpward ? undefined : panelPos.top,
            bottom: panelPos.openUpward ? window.innerHeight - panelPos.top : undefined,
            left: panelPos.left,
            width: PANEL_WIDTH,
            zIndex: 60,
          }}
          className="rounded-md border bg-popover text-popover-foreground shadow-lg"
        >
          <div className="flex items-center gap-2 border-b px-2.5 py-2">
            <Search className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team members…"
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {value && (
              <button
                type="button"
                onClick={() => pick(null)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
              >
                <X className="h-3.5 w-3.5" />
                Clear assignment
              </button>
            )}
            {!loaded ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">Loading…</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">No team members match</div>
            ) : (
              filtered.map((a) => {
                const isActive = a.id === value
                return (
                  <button
                    type="button"
                    key={a.id}
                    onClick={() => pick(a)}
                    className={cn(
                      "flex w-full items-center gap-3 px-3 py-2 text-sm text-left hover:bg-accent hover:text-accent-foreground",
                      isActive && "bg-blue-50 dark:bg-blue-950/30"
                    )}
                  >
                    <Avatar className="h-7 w-7">
                      {a.image && <AvatarImage src={a.image} alt={a.name} />}
                      <AvatarFallback className="bg-blue-600 text-white text-[10px] font-semibold">
                        {initials(a.name, a.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{a.name || a.email}</p>
                      <p className="text-xs text-muted-foreground truncate">{a.email}</p>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />}
                  </button>
                )
              })
            )}
          </div>
          <div className="border-t px-3 py-1.5 text-[10px] text-muted-foreground">
            {filtered.length} of {members.length} {teamLabel} member{members.length !== 1 ? "s" : ""}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
