import type { FunctionId } from "./functionRegistry"

export interface RequestBackDestination {
  href: string
  label: string
}

const SOURCE_DESTINATIONS: Record<string, RequestBackDestination> = {
  "all-requests": { href: "/admin/all-requests", label: "Back to All Requests" },
  "team-requests": { href: "/team-requests", label: "Back to Team Requests" },
  "finance-team-requests": { href: "/departments/finance/team-requests", label: "Back to Finance Team Requests" },
  "people-team-requests": { href: "/departments/hr/team-requests", label: "Back to People Team Requests" },
  "shipping": { href: "/shipping", label: "Back to Shipping Requests" },
  "shipping-sending": { href: "/shipping/sending", label: "Back to Export Requests" },
  "shipping-receiving": { href: "/shipping/receiving", label: "Back to Import Requests" },
  "maintenance": { href: "/maintenance", label: "Back to Maintenance Requests" },
  "purchase": { href: "/purchase", label: "Back to Purchase Requests" },
  "event": { href: "/event", label: "Back to Event Requests" },
  "travel": { href: "/travel", label: "Back to Travel Requests" },
  "hr": { href: "/hr", label: "Back to HR Requests" },
  "general": { href: "/general", label: "Back to General Requests" },
  "invoices": { href: "/departments/finance/invoices", label: "Back to Pre Paid Invoice Requests" },
  "reimbursement": { href: "/departments/finance/reimbursement", label: "Back to General Reimbursement Requests" },
  "travel-reimbursement": { href: "/departments/finance/travel-reimbursement", label: "Back to Travel Reimbursement Requests" },
  "sla-reminders": { href: "/departments/finance/sla-reminders", label: "Back to Finance SLA Reminders" },
  "admin-sla-reminders": { href: "/admin/sla-reminders", label: "Back to Administration SLA Reminders" },
  "departments/finance/all-requests": { href: "/departments/finance/all-requests", label: "Back to Finance Requests" },
  // Legacy source emitted before the Finance aggregate page had its own path.
  "departments/finance/reimbursement": { href: "/departments/finance/all-requests", label: "Back to Finance Requests" },
  "departments/hr/all-requests": { href: "/departments/hr/all-requests", label: "Back to People Requests" },
  "departments/hr/general": { href: "/departments/hr/general", label: "Back to People General Requests" },
  "departments/hr/letter": { href: "/departments/hr/letter", label: "Back to HR Letter Requests" },
}

const PORTAL_DESTINATIONS: Record<FunctionId, Record<string, RequestBackDestination>> = {
  admin: {
    "my-requests": { href: "/requests", label: "Back to Requests" },
    dashboard: { href: "/dashboard", label: "Back to Administration Dashboard" },
    notifications: { href: "/notifications", label: "Back to Notifications" },
  },
  finance: {
    "my-requests": { href: "/departments/finance/my-requests", label: "Back to Finance Requests" },
    dashboard: { href: "/departments/finance", label: "Back to Finance Dashboard" },
    notifications: { href: "/departments/finance/notifications", label: "Back to Finance Notifications" },
    services: { href: "/departments/finance/services", label: "Back to Finance Services" },
    tasks: { href: "/departments/finance/tasks", label: "Back to Finance Team Tasks" },
    feedback: { href: "/departments/finance/feedback", label: "Back to Finance Feedback & Reports" },
  },
  hr: {
    "my-requests": { href: "/departments/hr/my-requests", label: "Back to People Requests" },
    dashboard: { href: "/departments/hr", label: "Back to People Dashboard" },
    notifications: { href: "/departments/hr/notifications", label: "Back to People Notifications" },
    services: { href: "/departments/hr/services", label: "Back to People Services" },
    tasks: { href: "/departments/hr/tasks", label: "Back to People Team Tasks" },
    feedback: { href: "/departments/hr/feedback", label: "Back to People Feedback & Reports" },
  },
}

function portalForPath(pathname: string): FunctionId {
  if (/^\/departments\/finance(?:\/|$)/.test(pathname)) return "finance"
  if (/^\/departments\/hr(?:\/|$)/.test(pathname)) return "hr"
  return "admin"
}

function localUrl(href: string) {
  const origin = "https://portal.invalid"
  if (!href.startsWith("/") || href.startsWith("//")) return
  try {
    const url = new URL(href, origin)
    if (url.origin === origin) return url
  } catch {
    // Invalid return URLs use the portal's normal request list.
  }
}

function returnDestination(portal: FunctionId, href: string): RequestBackDestination | undefined {
  const url = localUrl(href)
  if (!url || portalForPath(url.pathname) !== portal) return
  const pathname = url.pathname.replace(/\/$/, "")
  const destination = [...Object.values(PORTAL_DESTINATIONS[portal]), ...Object.values(SOURCE_DESTINATIONS)]
    .find(entry => entry.href === pathname)
  if (destination) return { ...destination, href: destination.href + url.search + url.hash }
}

export function withRequestReturnTo(href: string, returnTo: string): string {
  const url = localUrl(href)
  if (!url || !/^\/(?:departments\/(?:finance|hr)\/)?requests\/[^/]+\/?$/.test(url.pathname)) return href
  const destination = returnDestination(portalForPath(url.pathname), returnTo)
  if (!destination) return href
  url.searchParams.set("returnTo", destination.href)
  return url.pathname + url.search + url.hash
}

/**
 * Resolve the request-detail return link without losing the portal that
 * opened the detail view. Direct links fall back to that portal's My Requests.
 */
export function getRequestBackDestination(pathname: string, source: string | null, returnTo?: string | null): RequestBackDestination {
  const portal = portalForPath(pathname)
  if (returnTo) {
    const previous = returnDestination(portal, returnTo)
    if (previous) return previous
  }
  if (source) {
    const destinations = PORTAL_DESTINATIONS[portal]
    if (Object.hasOwn(destinations, source)) return destinations[source]
    if (Object.hasOwn(SOURCE_DESTINATIONS, source)) {
      const destination = SOURCE_DESTINATIONS[source]
      if (portalForPath(destination.href) === portal) return destination
    }
  }
  return PORTAL_DESTINATIONS[portal]["my-requests"]
}
