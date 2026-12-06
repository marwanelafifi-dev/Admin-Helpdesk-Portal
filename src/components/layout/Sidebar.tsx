"use client"

import { useState, useEffect, useMemo, useCallback } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useSession } from "next-auth/react"
import {
  LayoutDashboard,
  FileText,
  Package,
  Wrench,
  ShoppingCart,
  CalendarDays,
  Plane,
  Users,
  UsersRound,
  UserCog,
  Shield,
  Settings,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  BarChart3,
  CheckSquare,
  AlertCircle,
  Database,
  Bell,
  Sparkles,
  Inbox,
  Building2,
  Megaphone,
  Calculator,
  Receipt,
  CreditCard,
  Headphones,
  AlarmClock,
  RefreshCw,
  MessageSquare,
  Home,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { canAccessPath, canAccessModule, getFirstAllowedPlatformAdminPath, hasPermission, type UserWithModuleAccess } from "@/lib/access"
import { canAccessAdministrationSlaReminders, isAdministrationTeamMember, modulesVisibleToFunction, roleToFunctionId } from "@/lib/functionRegistry"
import { DEFAULT_PLATFORM_SETTINGS, type SidebarFunctionId, type SupportFunctionId } from "@/lib/platformSettings"

import { useNewRequestsAndTasks } from "@/hooks/useNewRequestsAndTasks"
import { useMobileNav } from "./MobileNavContext"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const PORTAL_SWITCHER_ITEMS: { key: "admin" | "hr" | "finance"; name: string; href: string; icon: React.ElementType; logoKey: SupportFunctionId }[] = [
  { key: "admin", name: "Administration Team", href: "/departments/admin", icon: Building2, logoKey: "administration" },
  { key: "finance", name: "Finance Team", href: "/departments/finance/services", icon: Calculator, logoKey: "finance" },
  { key: "hr", name: "People Team", href: "/departments/hr/services", icon: Users, logoKey: "people" },
]

function PortalSwitcherIcon({ logoUrl, Icon }: { logoUrl?: string; Icon: React.ElementType }) {
  if (logoUrl) {
    return <img src={logoUrl} alt="" aria-hidden="true" className="mr-2 h-4 w-4 shrink-0 rounded-sm object-contain" />
  }
  return <Icon className="mr-2 h-4 w-4 shrink-0" />
}

interface NavItem {
  title: string
  href: string
  icon: React.ElementType
  children?: Omit<NavItem, "children">[]
}

const adminNavItems: NavItem[] = [
  { title: "Administration Team Services", href: "/departments/admin", icon: LayoutDashboard },
  {
    title: "Administration Team",
    href: "/dashboard",
    icon: Users,
    children: [
      { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { title: "Feedback & Reports", href: "/feedback-reports", icon: BarChart3 },
      { title: "SLA Reminders", href: "/admin/sla-reminders", icon: AlarmClock },
      { title: "Team Tasks", href: "/tasks", icon: CheckSquare },
      { title: "All Requests", href: "/admin/all-requests", icon: ClipboardList },
      { title: "Send Announcements", href: "/admin/announcements", icon: Megaphone },
    ],
  },
  { title: "Announcements", href: "/announcements", icon: Megaphone },
  { title: "My Requests", href: "/requests", icon: FileText },
  { title: "Team Requests", href: "/team-requests", icon: UsersRound },
  {
    title: "HR",
    href: "/hr",
    icon: UserCog,
    children: [
      { title: "Onboarding", href: "/hr/onboarding", icon: UserCog },
      { title: "Offboarding", href: "/hr/offboarding", icon: UserCog },
    ],
  },
  { title: "General Request", href: "/general", icon: Inbox },
  {
    title: "Shipping",
    href: "/shipping",
    icon: Package,
    children: [
      { title: "Import", href: "/shipping/receiving", icon: Package },
      { title: "Export", href: "/shipping/sending", icon: Package },
    ],
  },
  { title: "Maintenance", href: "/maintenance", icon: Wrench },
  { title: "Purchase", href: "/purchase", icon: ShoppingCart },
  { title: "Event", href: "/event", icon: CalendarDays },
  { title: "Travel", href: "/travel", icon: Plane },
]

// Platform-wide superadmin tools — intentionally NOT part of any business
// function's sidebar (Administration Team, People Team, Finance Team). Gated
// purely by permission (manage_users, settings, page:admin-roles,
// page:admin-audit, page:admin-database), reachable from any portal via the
// TopBar icon or the /landing "Platform Administration" tile.
const platformAdminNavItems: NavItem[] = [
  { title: "Users", href: "/admin/users", icon: Users },
  { title: "Roles - Si-Ware Systems", href: "/admin/roles", icon: Shield },
  { title: "Roles - BUCHI", href: "/admin/roles/buchi", icon: Shield },
  { title: "Settings", href: "/admin/settings", icon: Settings },
  { title: "Notifications", href: "/admin/notifications", icon: Bell },
  { title: "What’s New & Releases", href: "/admin/portal-updates", icon: Sparkles },
  { title: "Portal Feedback", href: "/admin/portal-feedback", icon: MessageSquare },
  { title: "Company Data - Si-Ware", href: "/admin/company-data", icon: Building2 },
  { title: "Company Data - BUCHI", href: "/admin/company-data/buchi", icon: Building2 },
  { title: "Audit Trail", href: "/admin/audit-trail", icon: Shield },
  { title: "Database", href: "/admin/database", icon: Database },
]

const hrNavItems: NavItem[] = [
  { title: "People Team Services", href: "/departments/hr/services", icon: LayoutDashboard },
  {
    title: "People Team",
    href: "/departments/hr",
    icon: Users,
    children: [
      { title: "Dashboard", href: "/departments/hr", icon: LayoutDashboard },
      { title: "Feedback & Reports", href: "/departments/hr/feedback", icon: BarChart3 },
      { title: "Team Tasks", href: "/departments/hr/tasks", icon: CheckSquare },
      { title: "All Requests", href: "/departments/hr/all-requests", icon: ClipboardList },
      { title: "Contract Renewals", href: "/departments/hr/contract-renewals", icon: RefreshCw },
    ],
  },
  // Requester-facing module pages live outside the People Team group — one entry
  // per HR module (mirrors "General Request" sitting outside "Administration
  // Team" in the admin sidebar). Add new HR modules here as they're built.
  { title: "My Requests", href: "/departments/hr/my-requests", icon: ClipboardList },
  { title: "Team Requests", href: "/departments/hr/team-requests", icon: UsersRound },
  { title: "General Request", href: "/departments/hr/general", icon: Inbox },
  { title: "HR Letter Request", href: "/departments/hr/letter", icon: FileText },
]

const financeNavItems: NavItem[] = [
  { title: "Finance Team Services", href: "/departments/finance/services", icon: LayoutDashboard },
  {
    title: "Finance Team",
    href: "/departments/finance",
    icon: Calculator,
    children: [
      { title: "Dashboard", href: "/departments/finance", icon: LayoutDashboard },
      { title: "Team Tasks", href: "/departments/finance/tasks", icon: CheckSquare },
      { title: "Feedback & Reports", href: "/departments/finance/feedback", icon: MessageSquare },
      { title: "SLA Reminders", href: "/departments/finance/sla-reminders", icon: AlarmClock },
      { title: "All Requests", href: "/departments/finance/all-requests", icon: ClipboardList },
    ],
  },
  // Requester-facing module pages live outside the Finance Team group — one
  // entry per Finance module. Add new Finance modules here as they're built.
  { title: "My Requests", href: "/departments/finance/my-requests", icon: ClipboardList },
  { title: "Team Requests", href: "/departments/finance/team-requests", icon: UsersRound },
  { title: "General Reimbursement", href: "/departments/finance/reimbursement", icon: Receipt },
  { title: "Travel Reimbursement", href: "/departments/finance/travel-reimbursement", icon: Plane },
  { title: "Pre Paid Invoice", href: "/departments/finance/invoices", icon: CreditCard },
]

const SETTINGS_KEY = "arp_platform_settings"

export function Sidebar({ portal = "admin" }: { portal?: "admin" | "hr" | "finance" | "platform-admin" }) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session, status } = useSession()
  const [collapsed, setCollapsed] = useState(false)
  const sidebarFunction: SidebarFunctionId | null = portal === "hr" ? "hr" : portal === "finance" ? "finance" : portal === "admin" ? "admin" : null
  const defaultBranding = sidebarFunction
    ? DEFAULT_PLATFORM_SETTINGS.sidebarBrandingByFunction[sidebarFunction]
    : { name: "Platform Administration", subtitle: "Si-Ware Systems" }

  // Listen for the topbar hamburger toggle. On desktop the hamburger
  // collapses/expands the sidebar; on mobile the same button opens the
  // drawer (handled by MobileNavContext instead).
  useEffect(() => {
    const onToggle = () => setCollapsed((c) => !c)
    window.addEventListener("arp:toggle-sidebar", onToggle)
    return () => window.removeEventListener("arp:toggle-sidebar", onToggle)
  }, [])
  const [brandName, setBrandName] = useState(defaultBranding.name)
  const [brandSubtitle, setBrandSubtitle] = useState(defaultBranding.subtitle)
  const [administrationExpanded, setAdministrationExpanded] = useState(
    pathname.startsWith("/admin/all-requests") || pathname.startsWith("/admin/announcements") || pathname.startsWith("/tasks") || pathname.startsWith("/feedback-reports")
  )
  const [shippingExpanded, setShippingExpanded] = useState(pathname.startsWith("/shipping"))
  const [hrExpanded, setHrExpanded] = useState(pathname.startsWith("/hr"))
  const [hrTeamExpanded, setHrTeamExpanded] = useState(
    pathname === "/departments/hr" || pathname.startsWith("/departments/hr/all-requests") || pathname.startsWith("/departments/hr/tasks") || pathname.startsWith("/departments/hr/feedback")
  )
  const [financeTeamExpanded, setFinanceTeamExpanded] = useState(
    pathname === "/departments/finance" || pathname.startsWith("/departments/finance/all-requests") || pathname.startsWith("/departments/finance/tasks") || pathname.startsWith("/departments/finance/feedback") || pathname.startsWith("/departments/finance/sla-reminders")
  )
  // When the sidebar is collapsed, clicking a parent opens a flyout popover
  // anchored to that parent's row so the user can pick a child page without
  // expanding the whole sidebar. Tracked by parent title.
  const [flyoutOpen, setFlyoutOpen] = useState<string | null>(null)
  // Close the flyout when the user navigates away or clicks elsewhere.
  useEffect(() => {
    setFlyoutOpen(null)
  }, [pathname])
  useEffect(() => {
    if (!flyoutOpen) return
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target.closest("[data-sidebar-flyout]") && !target.closest("[data-sidebar-flyout-trigger]")) {
        setFlyoutOpen(null)
      }
    }
    document.addEventListener("mousedown", onClick)
    return () => document.removeEventListener("mousedown", onClick)
  }, [flyoutOpen])

  const permissions = session?.user?.permissions ?? []
  const role = session?.user?.role
  const { open: mobileOpen } = useMobileNav()
  const platformAdminPath = getFirstAllowedPlatformAdminPath(permissions, role)
  const portalHomeHref = portal === "hr"
    ? "/departments/hr/services"
    : portal === "finance"
      ? "/departments/finance/services"
      : portal === "platform-admin"
        ? platformAdminPath || "/admin/users"
        : "/departments/admin"
  const [itServiceDeskUrl, setItServiceDeskUrl] = useState("")
  const [itServiceDeskEnabled, setItServiceDeskEnabled] = useState(true)
  const [supportFunctionLogos, setSupportFunctionLogos] = useState<Record<SupportFunctionId, string>>({
    administration: "", people: "", finance: "", it: "",
  })
  const [financeSlaReminderCount, setFinanceSlaReminderCount] = useState(0)

  // Per-module "new" request counts and todo task count.
  // Drives small badges next to sidebar items so admins can see at a glance
  // which module pages have new submissions waiting.
  const { newRequestsByModule, newTasksCount } = useNewRequestsAndTasks()
  // Only Administration Team / Full Access should see the per-page badges.
  // Regular requesters submit their own requests — they don't need to be
  // notified that they themselves have items in "New" status.
  const isAdminAudience = role === "Full Access" || isAdministrationTeamMember(role)

  useEffect(() => {
    const canSeeFinanceSlaHistory = role === "Full Access" || roleToFunctionId(role) === "finance"
    if (portal !== "finance" || !canSeeFinanceSlaHistory) {
      setFinanceSlaReminderCount(0)
      return
    }
    let active = true
    const refresh = () => {
      fetch("/api/finance/sla-reminders", { credentials: "include", cache: "no-store" })
        .then((response) => response.ok ? response.json() : null)
        .then((data) => { if (active) setFinanceSlaReminderCount(Number(data?.count) || 0) })
        .catch(() => { if (active) setFinanceSlaReminderCount(0) })
    }
    refresh()
    const interval = window.setInterval(refresh, 60_000)
    return () => { active = false; window.clearInterval(interval) }
  }, [portal, role])

  const searchParams = useSearchParams()
  const source = searchParams.get("source")

  useEffect(() => {
    setBrandName(defaultBranding.name)
    setBrandSubtitle(defaultBranding.subtitle)
    if (!sidebarFunction) return
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      if (raw) {
        const s = JSON.parse(raw)
        const branding = s.sidebarBrandingByFunction?.[sidebarFunction]
        if (branding) {
          if (typeof branding.name === "string") setBrandName(branding.name)
          if (typeof branding.subtitle === "string") setBrandSubtitle(branding.subtitle)
        } else if (sidebarFunction === "admin") {
          if (s.sidebarBrandName) {
            setBrandName(s.sidebarBrandName === "Admin Portal" ? "Administration Team" : s.sidebarBrandName)
          }
          if (s.sidebarBrandSubtitle) setBrandSubtitle(s.sidebarBrandSubtitle)
        }
      }
    } catch {}
  }, [defaultBranding.name, defaultBranding.subtitle, sidebarFunction])

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (!data?.settings) return
        const enabled = data.settings.itServiceDeskEnabled !== false
        setItServiceDeskEnabled(enabled)
        setItServiceDeskUrl(enabled ? data.settings.itServiceDeskUrl || process.env.NEXT_PUBLIC_IT_SERVICE_DESK_URL || "" : "")
        setSupportFunctionLogos({
          administration: data.settings.supportFunctionLogos?.administration || "",
          people: data.settings.supportFunctionLogos?.people || "",
          finance: data.settings.supportFunctionLogos?.finance || "",
          it: data.settings.supportFunctionLogos?.it || "",
        })
      })
      .catch(() => setItServiceDeskUrl(process.env.NEXT_PUBLIC_IT_SERVICE_DESK_URL || ""))
  }, [])

  const canUseItServiceDesk = hasPermission(permissions, "page:it-services")

  // Note: new-request and new-task tracking is centralized in useNewRequestsAndTasks
  // hook above. Storage events, focus, and a 30s interval keep it fresh.

  const moduleForHref = useCallback((href: string): string | null => {
    if (href === "/hr/onboarding" || href.startsWith("/hr/onboarding/")) return "hr-onboarding"
    if (href === "/hr/offboarding" || href.startsWith("/hr/offboarding/")) return "hr-offboarding"
    if (href.startsWith("/hr")) return "hr"
    if (href === "/shipping/receiving" || href.startsWith("/shipping/receiving/")) return "shipping-receiving"
    if (href === "/shipping/sending"   || href.startsWith("/shipping/sending/"))   return "shipping-sending"
    if (href.startsWith("/shipping")) return "shipping"
    if (href.startsWith("/maintenance")) return "maintenance"
    if (href.startsWith("/purchase")) return "purchase"
    if (href.startsWith("/event")) return "event"
    if (href.startsWith("/travel")) return "travel"
    if (href.startsWith("/general")) return "general"
    return null
  }, [])

  const canSee = useCallback(
    (href: string) => {
      if (status !== "authenticated" || !canAccessPath(href, permissions, role)) {
        return false
      }

      // Check module-level access restrictions
      const mod = moduleForHref(href)
      if (mod) {
        // Map submodule keys (hr-onboarding, shipping-receiving) back to base modules
        const baseModule = mod.split("-")[0] as any
        const userWithModules: UserWithModuleAccess = {
          id: session?.user?.id,
          email: session?.user?.email ?? undefined,
          role: session?.user?.role as string,
          readModules: (session?.user as any)?.readModules,
          readAllModules: (session?.user as any)?.readAllModules,
        }
        return canAccessModule(userWithModules, baseModule)
      }

      return true
    },
    [status, permissions, role, session?.user?.id, session?.user?.email, session?.user?.role, moduleForHref]
  )

  // Pre-compute the all-requests total once instead of recomputing on every call
  // Full Access sees the raw total across every module (it's a super-admin
  // role); every other audience is scoped to modules its own portal/function
  // can actually see, so the "All Requests" badge count never hints at the
  // existence of another function's exclusive requests (e.g. hr_general,
  // finance_reimbursement).
  const visibleModuleKeys = useMemo(
    () => (role === "Full Access" || portal === "platform-admin" ? null : new Set(modulesVisibleToFunction(portal))),
    [role, portal]
  )
  const allRequestsTotal = useMemo(() =>
    Object.entries(newRequestsByModule)
      .filter(([key]) => !key.includes("-"))
      .filter(([key]) => !visibleModuleKeys || visibleModuleKeys.has(key))
      .reduce((sum, [, count]) => sum + count, 0),
    [newRequestsByModule, visibleModuleKeys]
  )

  const badgeCountForHref = useCallback((href: string): number => {
    if (href === "/departments/finance/sla-reminders") return financeSlaReminderCount
    if (!isAdminAudience) return 0
    if (href === "/tasks") return newTasksCount
    if (href === "/admin/all-requests") return allRequestsTotal
    const mod = moduleForHref(href)
    if (mod) return newRequestsByModule[mod] ?? 0
    return 0
  }, [financeSlaReminderCount, isAdminAudience, newTasksCount, allRequestsTotal, newRequestsByModule, moduleForHref])

  const navItemsForPortal = portal === "hr" ? hrNavItems : portal === "finance" ? financeNavItems : portal === "platform-admin" ? platformAdminNavItems : adminNavItems

  const visibleNavItems = useMemo(() =>
    navItemsForPortal.reduce<NavItem[]>((items, item) => {
      const canSeeFinanceSlaHistory = role === "Full Access" || roleToFunctionId(role) === "finance"
      const canSeeAdministrationSlaHistory = canAccessAdministrationSlaReminders(role, permissions)
      const children = item.children?.filter((child) =>
        canSee(child.href)
        && (child.href !== "/departments/finance/sla-reminders" || canSeeFinanceSlaHistory)
        && (child.href !== "/admin/sla-reminders" || canSeeAdministrationSlaHistory)
      )
      const itemVisible = canSee(item.href) || Boolean(children?.length)
      if (!itemVisible) return items
      items.push({ ...item, children: children?.length ? children : undefined })
      return items
    }, []),
    [canSee, portal, role]
  )

  const isActive = useCallback((href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard"
    if (href === "/departments/hr") return pathname === "/departments/hr"
    if (href === "/departments/hr/general") {
      return pathname.startsWith("/departments/hr/general")
        || (pathname.startsWith("/departments/hr/requests/") && !pathname.includes("/HRLTR-"))
    }
    if (href === "/departments/hr/letter") {
      return pathname.startsWith("/departments/hr/letter") || pathname.includes("/departments/hr/requests/HRLTR-")
    }
    if (href === "/departments/finance") return pathname === "/departments/finance"
    if (href === "/departments/finance/reimbursement") {
      return pathname.startsWith("/departments/finance/reimbursement") || (pathname.startsWith("/departments/finance/requests/") && source === "reimbursement")
    }
    if (href === "/departments/finance/travel-reimbursement") {
      return pathname.startsWith("/departments/finance/travel-reimbursement") || (pathname.startsWith("/departments/finance/requests/") && source === "travel-reimbursement")
    }
    if (href === "/departments/finance/invoices") {
      return pathname.startsWith("/departments/finance/invoices") || (pathname.startsWith("/departments/finance/requests/") && source === "invoices")
    }
    if (pathname.startsWith("/requests/")) {
      if (href === "/admin/all-requests") return source === "all-requests"
      if (href === "/requests") return source === "my-requests"
      return source === href.slice(1)
    }
    if (href === "/admin/company-data") return pathname === href
    if (href === "/admin/roles") return pathname === href
    if (href === "/admin/all-requests") return pathname === "/admin/all-requests"
    if (href === "/requests") return pathname === "/requests"
    return pathname.startsWith(href)
  }, [pathname, source])

  return (
    <aside
      className={cn(
        // Below lg: fixed drawer that slides in from the left. Above lg: stays
        // inline in the flex layout next to the page content.
        "fixed inset-y-0 left-0 z-40 flex flex-col bg-slate-900 text-white",
        "transition-transform duration-300 ease-in-out lg:transition-all lg:translate-x-0",
        mobileOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        "lg:relative lg:flex-shrink-0",
        collapsed ? "w-64 lg:w-16" : "w-64"
      )}
    >
      {/* Branding */}
      <div className={cn(
        "flex h-16 items-center gap-3 border-b border-r border-blue-100 bg-white px-5 shadow-[0_10px_30px_-24px_rgba(30,64,175,0.2)] dark:border-sky-300/15 dark:!bg-[#0d223b] dark:shadow-[0_10px_30px_-22px_rgba(0,0,0,0.9)]",
        collapsed && "justify-center px-0"
      )} suppressHydrationWarning>
        {collapsed ? (
          <Link href="/landing" title="Si-Ware Portal home" aria-label="Si-Ware Portal home" className="group flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border-0 !bg-transparent !shadow-none transition-transform duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:!bg-transparent dark:focus-visible:ring-cyan-300">
            <Home className="h-5 w-5 text-[#173f91] dark:text-white" strokeWidth={2} aria-hidden="true" />
          </Link>
        ) : (
          <div className="overflow-hidden" suppressHydrationWarning>
            <div className="flex items-center gap-1 text-sm font-bold tracking-tight whitespace-nowrap">
              <Link href="/landing" className="rounded text-[#173f91] transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-white dark:hover:text-cyan-200 dark:focus-visible:ring-cyan-300">
                Home
              </Link>
              <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">/</span>
              <Link href={portalHomeHref} className="rounded text-[#173f91] transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-white dark:hover:text-cyan-200 dark:focus-visible:ring-cyan-300">
                {brandName}
              </Link>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-300">{brandSubtitle}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto py-4 space-y-0.5 px-2">
        {visibleNavItems.map((item) => {
          if (item.children) {
            const isShipping = item.title === "Shipping"
            const isHR = item.title === "HR"
            const isAdministration = item.title === "Administration Team"
            const isHRTeam = item.title === "People Team"
            const isFinanceTeam = item.title === "Finance Team"

            let expanded = false
            let setExpandedFn: (val: boolean) => void = () => {}
            let active = false

            if (isShipping) {
              expanded = shippingExpanded
              setExpandedFn = (val) => setShippingExpanded(val)
              active = pathname.startsWith("/shipping") && pathname !== "/shipping"
            } else if (isHR) {
              expanded = hrExpanded
              setExpandedFn = (val) => setHrExpanded(val)
              active = pathname.startsWith("/hr") && pathname !== "/hr"
            } else if (isAdministration) {
              expanded = administrationExpanded
              setExpandedFn = (val) => setAdministrationExpanded(val)
              active = pathname.startsWith("/admin/all-requests") || pathname.startsWith("/admin/announcements") || pathname.startsWith("/tasks") || pathname.startsWith("/feedback-reports") || pathname === "/dashboard"
            } else if (isHRTeam) {
              expanded = hrTeamExpanded
              setExpandedFn = (val) => setHrTeamExpanded(val)
              active = pathname === "/departments/hr" || pathname.startsWith("/departments/hr/all-requests") || pathname.startsWith("/departments/hr/tasks") || pathname.startsWith("/departments/hr/feedback") || pathname.startsWith("/departments/hr/contract-renewals")
            } else if (isFinanceTeam) {
              expanded = financeTeamExpanded
              setExpandedFn = (val) => setFinanceTeamExpanded(val)
              active = pathname === "/departments/finance" || pathname.startsWith("/departments/finance/all-requests") || pathname.startsWith("/departments/finance/tasks") || pathname.startsWith("/departments/finance/feedback") || pathname.startsWith("/departments/finance/sla-reminders")
            }

            const isFlyoutOpen = flyoutOpen === item.title
            return (
              <div key={item.title} className="relative">
                <button
                  data-sidebar-flyout-trigger
                  onClick={() => {
                    if (collapsed) {
                      // On collapsed sidebar: expand the sidebar, open the
                      // section, and soft-navigate to the first child.
                      // router.push avoids the full-page reload that
                      // window.location.href triggers.
                      const firstChild = item.children?.[0]
                      setCollapsed(false)
                      setExpandedFn(true)
                      if (firstChild) {
                        router.push(firstChild.href)
                      }
                    } else {
                      setExpandedFn(!expanded)
                    }
                  }}
                  title={collapsed ? item.title : undefined}
                  aria-label={collapsed ? `Open ${item.title}` : undefined}
                  aria-expanded={!collapsed ? expanded : undefined}
                  className={cn(
                    "w-full flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                    active
                      ? "bg-blue-600 text-white"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  )}
                >
                  <item.icon className="h-5 w-5 flex-shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 text-left whitespace-nowrap truncate">{item.title}</span>
                      {(() => {
                        // Aggregate badge counts across all children that the user can see.
                        // For Administration Team's parent, that means All Requests + Team Tasks.
                        const parentBadge = (item.children ?? []).reduce(
                          (sum, c) => sum + badgeCountForHref(c.href),
                          0
                        )
                        return parentBadge > 0 ? (
                          <span
                            className={cn(
                              "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold animate-in zoom-in-50 duration-300",
                              active ? "bg-white text-blue-700" : "bg-red-500 text-white"
                            )}
                            title={`${parentBadge} new`}
                          >
                            {parentBadge > 99 ? "99+" : parentBadge}
                          </span>
                        ) : null
                      })()}
                      {expanded ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </>
                  )}
                </button>

                {!collapsed && expanded && (
                  <div className="ml-3 mt-0.5 space-y-0.5 border-l border-slate-700 pl-3">
                    {item.children.map((child) => {
                      const childActive = pathname === child.href
                      const childBadge = badgeCountForHref(child.href)

                      return (
                        <Link
                          key={child.title}
                          href={child.href}
                          aria-current={childActive ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                            childActive
                              ? "bg-blue-600 text-white"
                              : "text-slate-400 hover:bg-slate-800 hover:text-white"
                          )}
                        >
                          <child.icon className="h-4 w-4 flex-shrink-0" />
                          <span className="flex-1 whitespace-nowrap truncate">{child.title}</span>
                          {childBadge > 0 && (
                            <span
                              className={cn(
                                "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold animate-in zoom-in-50 duration-300",
                                child.href === "/departments/finance/sla-reminders"
                                  ? childActive ? "bg-white text-amber-700" : "bg-amber-400 text-amber-950 animate-pulse"
                                  : childActive ? "bg-white text-blue-700" : "bg-red-500 text-white"
                              )}
                              title={`${childBadge} new`}
                            >
                              {childBadge > 99 ? "99+" : childBadge}
                            </span>
                          )}
                        </Link>
                      )
                    })}
                  </div>
                )}

                {/* Collapsed-sidebar flyout: rendered into a portal-like
                    position via `fixed`, anchored to the trigger's bounding
                    rect so the nav's overflow-y-auto can't clip it. */}
                {/* Flyout removed — clicking a collapsed parent expands the
                    sidebar and navigates to its first child instead. */}
              </div>
            )
          }

          const active = isActive(item.href)
          return (
            <Link
              key={item.title}
              href={item.href}
              title={collapsed ? item.title : undefined}
              aria-label={collapsed ? item.title : undefined}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                collapsed && "justify-center",
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <item.icon className="h-5 w-5 flex-shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 whitespace-nowrap truncate">{item.title}</span>
                  {(() => {
                    const count = badgeCountForHref(item.href)
                    if (count <= 0) return null
                    return (
                      <span
                        className={cn(
                          "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold animate-in zoom-in-50 duration-300",
                          active ? "bg-white text-blue-700" : "bg-red-500 text-white"
                        )}
                        title={`${count} new`}
                      >
                        {count > 99 ? "99+" : count}
                      </span>
                    )
                  })()}
                </>
              )}
              {/* When collapsed, show a small dot indicator on the icon if there are new items */}
              {collapsed && badgeCountForHref(item.href) > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500" />
              )}
            </Link>
          )
        })}
      </nav>

      {/* Switch Portal — fixed at the bottom regardless of nav scroll
          position, available from every portal (Admin/HR/Finance/Platform
          Admin). Opens a dropdown to jump straight to another support
          function's services hub, instead of routing through /landing. */}
      <div className="border-t border-slate-700 p-2" suppressHydrationWarning>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              title={collapsed ? "Switch Portal" : undefined}
              aria-label={collapsed ? "Switch portal" : undefined}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors",
                collapsed && "justify-center"
              )}
            >
              <Building2 className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1 text-left whitespace-nowrap truncate">Switch Portal</span>}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align={collapsed ? "center" : "start"} className="w-56">
            <DropdownMenuLabel>Switch Portal</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {PORTAL_SWITCHER_ITEMS.map((item) => (
              <DropdownMenuItem
                key={item.key}
                onClick={() => router.push(item.href)}
                className={cn(portal === item.key && "bg-accent")}
              >
                <PortalSwitcherIcon logoUrl={supportFunctionLogos[item.logoKey]} Icon={item.icon} />
                {item.name}
              </DropdownMenuItem>
            ))}
            {canUseItServiceDesk && <DropdownMenuItem
              onClick={() => {
                if (itServiceDeskUrl) {
                  window.open(itServiceDeskUrl, "_blank", "noopener,noreferrer")
                } else {
                  router.push("/landing#it-service-desk")
                }
              }}
              disabled={!itServiceDeskEnabled || !itServiceDeskUrl}
            >
              <PortalSwitcherIcon logoUrl={supportFunctionLogos.it} Icon={Headphones} />
              IT Team{!itServiceDeskEnabled || !itServiceDeskUrl ? " (unavailable)" : ""}
            </DropdownMenuItem>}
            {platformAdminPath && (
              <DropdownMenuItem onClick={() => router.push(platformAdminPath)} className={cn(portal === "platform-admin" && "bg-accent")}>
                <Shield className="mr-2 h-4 w-4" />
                Platform Administration
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/landing")}>
              View all support functions
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Collapse toggle */}
      <div className="border-t border-slate-700 p-2">
        <button
          onClick={() => setCollapsed(!collapsed)}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="w-full flex items-center justify-center p-2 rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
        >
          {collapsed ? (
            <PanelLeftOpen className="h-5 w-5" />
          ) : (
            <PanelLeftClose className="h-5 w-5" />
          )}
        </button>
      </div>
    </aside>
  )
}

/**
 * Floating submenu shown when a collapsed-sidebar parent is clicked.
 * Uses `position: fixed` so it escapes the parent `<nav>`'s overflow-y-auto
 * which would otherwise clip an absolutely-positioned panel.
 *
 * Positioning logic: anchors to the bounding rect of the trigger button
 * carrying `[data-sidebar-flyout-trigger]` inside the current row, with a
 * small left offset so it sits just outside the sidebar.
 */
function CollapsedFlyout({
  title,
  childItems,
  pathname,
  badgeCountForHref,
  onClose,
}: {
  title: string
  childItems: Array<{ title: string; href: string; icon: React.ElementType }>
  pathname: string
  badgeCountForHref: (href: string) => number
  onClose: () => void
}) {
  const router = useRouter()
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  useEffect(() => {
    // Find the trigger button that opened us (its sibling parent's trigger).
    // We tag the current row by searching the DOM for the matching title.
    const triggers = document.querySelectorAll<HTMLElement>("[data-sidebar-flyout-trigger]")
    let anchor: HTMLElement | null = null
    triggers.forEach((t) => {
      if (t.getAttribute("title") === title || t.textContent?.includes(title)) {
        anchor = t
      }
    })
    if (!anchor) return
    const rect = (anchor as HTMLElement).getBoundingClientRect()
    setPos({ top: rect.top, left: rect.right + 4 })
  }, [title])

  useEffect(() => {
    // Close on outside click only — clicks on flyout children navigate
    // programmatically via router.push, so we don't need to special-case
    // them here. Listener is registered on the next tick so the click
    // that opened the flyout doesn't immediately close it.
    let active = false
    const armId = setTimeout(() => { active = true }, 0)
    const onClick = (e: MouseEvent) => {
      if (!active) return
      const target = e.target as HTMLElement
      if (target.closest("[data-collapsed-flyout]")) return
      if (target.closest("[data-sidebar-flyout-trigger]")) return
      onClose()
    }
    document.addEventListener("click", onClick)
    return () => {
      clearTimeout(armId)
      document.removeEventListener("click", onClick)
    }
  }, [onClose])

  if (!pos) return null

  return (
    <div
      data-collapsed-flyout
      style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 60 }}
      className="min-w-[220px] rounded-md border border-slate-700 bg-slate-900 shadow-2xl py-1"
    >
      <div className="px-3 py-2 border-b border-slate-700 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </div>
      {childItems.map((child) => {
        const childActive = pathname === child.href
        const childBadge = badgeCountForHref(child.href)
        return (
          <button
            key={child.title}
            type="button"
            // Navigate programmatically — router.push is synchronous from
            // the caller's POV, and we close the flyout right after. No
            // <Link> involved so there's no race with React's synthetic
            // click delegation vs the document-level outside-click listener.
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              console.log("[Flyout] navigating to:", child.href)
              onClose()
              // Hard navigate via window.location to bypass any router
              // weirdness. A full page reload is fine for sidebar clicks.
              window.location.href = child.href
            }}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 text-sm text-left transition-colors",
              childActive
                ? "bg-blue-600 text-white"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            )}
          >
            <child.icon className="h-4 w-4 flex-shrink-0" />
            <span className="flex-1 whitespace-nowrap truncate">{child.title}</span>
            {childBadge > 0 && (
              <span
                className={cn(
                  "inline-flex items-center justify-center min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-bold",
                  childActive ? "bg-white text-blue-700" : "bg-red-500 text-white"
                )}
              >
                {childBadge > 99 ? "99+" : childBadge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
