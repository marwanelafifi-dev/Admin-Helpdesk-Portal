"use client"
import { RenewalDecision } from "./RenewalDecision"
import { hrReminderDate, managerRenewalStage, renewalNoticeForManager, todayCairo, isTestEmailLog, type RenewalCycle, type RenewalTest, type RenewalNotification } from "@/lib/contractRenewals"
import { RenewalAlerts } from "./RenewalAlerts"
import { AddManualEmployee, DeleteManualRecord } from "./ManualEmployee"
import { DeliveryTest } from "./DeliveryTest"
import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Clock3, MailCheck, Play, RefreshCw, Search, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Employee = { manual?: boolean; isActive: boolean; email: string; fullName: string; employeeId?: string; department?: string; managerEmail?: string; startDate?: string; lastRenewalDate?: string; remindersPaused: boolean }
type Notice = RenewalNotification
type Data = { canManage: boolean; canTest: boolean; tests: RenewalTest[]; employees: Employee[]; cycles: RenewalCycle[]; notifications: Notice[]; sync: { lastSuccessAt?: string }; config: { dryRun: boolean; writeback: boolean } }
type SortField = "department" | "managerEmail" | "fullName" | "startDate" | "lastRenewalDate" | "contractEnd" | "reminderDate" | "decisionAt"
type DateField = "reminderDate" | "contractEnd" | "startDate" | "lastRenewalDate" | "decisionAt"
const dateLabels: Record<DateField, string> = {
  reminderDate: "Reminder date", contractEnd: "Contract end", startDate: "Start date", lastRenewalDate: "Last renewal", decisionAt: "Decision date",
}
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true })
const title = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
const defaultColumnWidths: Record<string, number> = {
  "Employee ID": 100, Employee: 160, Manager: 235, Department: 220,
  "Start date": 115, "Last renewal": 115, "Contract end": 115, Status: 140,
  "Reminder delivery": 230, "Delivery setting": 155, Decision: 130, "Decided by": 190,
  "Decision date": 180, Comment: 200, "HR follow-up": 250,
}
export default function ContractRenewalsPage() {
  const [tab, setTab] = useState<"notifications" | "decisions" | "audit">("notifications")
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>({})
  useEffect(() => {
    const readTab = () => {
      const key = new URLSearchParams(window.location.search).get("tab")
      setTab(key === "decisions" || key === "audit" ? key : "notifications")
    }
    readTab()
    window.addEventListener("popstate", readTab)
    return () => window.removeEventListener("popstate", readTab)
  }, [])
  function selectTab(next: typeof tab) {
    const url = new URL(window.location.href)
    url.searchParams.set("tab", next)
    window.history.replaceState(window.history.state, "", url)
    setTab(next)
    setSort(null)
  }
  const [decision, setDecision] = useState<"all" | "renew" | "not_renew" | "test_renew" | "test_not_renew">("all")
  const [department, setDepartment] = useState("")
  const [manager, setManager] = useState("")
  const [notificationStatus, setNotificationStatus] = useState("pending")
  const [dateField, setDateField] = useState<DateField>("reminderDate")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [sort, setSort] = useState<{ field: SortField; direction: "ascending" | "descending" } | null>(null)
  function toggleSort(field: SortField) {
    setSort(previous => ({ field, direction: previous?.field === field && previous.direction === "ascending" ? "descending" : "ascending" }))
  }
  const [data, setData] = useState<Data | null>(null); const [query, setQuery] = useState(""); const [busy, setBusy] = useState<"sync" | "run" | "delivery" | null>(null); const [error, setError] = useState("")
  async function changeDelivery(email: string, paused: boolean) {
    setBusy("delivery")
    setError("")
    try {
      const response = await fetch("/api/contract-renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_reminders_paused", email, paused }),
      })
      if (!response.ok) throw new Error("Could not save the delivery setting.")
      setData(current => current && ({
        ...current, employees: current.employees.map(employee => employee.email === email ? { ...employee, remindersPaused: paused } : employee),
      }))
    } catch {
      setError("Could not confirm the delivery setting. Refresh the page to check it.")
    } finally {
      setBusy(null)
    }
  }
  const load = async () => { const response = await fetch("/api/contract-renewals", { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setData(body) }
  useEffect(() => {
    const refresh = () => { void load().catch(cause => setError(cause.message)) }
    refresh()
    window.addEventListener("focus", refresh)
    const interval = window.setInterval(refresh, 30_000)
    return () => { window.removeEventListener("focus", refresh); window.clearInterval(interval) }
  }, [])
  const action = async (value: "sync" | "run") => { setBusy(value); setError(""); try { const response = await fetch("/api/contract-renewals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: value }) }); const body = await response.json(); if (!response.ok) throw new Error(body.error); await load() } catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed") } finally { setBusy(null) } }
  const rows = useMemo(() => {
    const employees = new Map(data?.employees.map(employee => [employee.email, employee]))
    const search = query.trim().toLowerCase()
    const matches = (data?.cycles ?? []).flatMap(cycle => {
      const employee = employees.get(cycle.employeeEmail)
      if (!employee || (department && employee.department !== department) || (manager && employee.managerEmail !== manager)) return []
      const fields = [employee.fullName, employee.employeeId, employee.department, employee.managerEmail]
      return fields.join(" ").toLowerCase().includes(search) ? [{ cycle, employee }] : []
    })
    return matches
  }, [data, query, department, manager])
  const testByCycle = new Map(data?.tests?.map(test => [test.cycleId, test]))
  const emailRecords = (data?.notifications ?? []).filter(n => n.channel === "email")
  const history = new Map(emailRecords.map(n => [`${n.cycleId}/${n.stage}`, n]))
  const today = todayCairo()
  const inDateRange = (date?: string) => Boolean(date && (!dateFrom || date >= dateFrom) && (!dateTo || date <= dateTo))
  const datesInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo)
  const dateFiltered = Boolean(dateFrom || dateTo)
  const calendarDate = (value?: string) => value ? todayCairo(new Date(value)) : ""
  const compareValues = (a: string, b: string) => {
    if (Boolean(a) !== Boolean(b)) return a ? -1 : 1
    const order = collator.compare(a, b)
    return sort?.direction === "descending" ? -order : order
  }
  const baseSortValue = (row: typeof rows[number], field: SortField) => {
    if (field === "contractEnd") return row.cycle.contractEnd
    if (field === "reminderDate" || field === "decisionAt") return ""
    return row.employee[field] || ""
  }
  const notificationRows = rows.flatMap(row => {
    const { cycle, employee } = row
    const due = managerRenewalStage(cycle, emailRecords, employee.managerEmail, [], today)
    const notices = [cycle.notice1, cycle.notice2, cycle.notice3].flatMap((date, i) => {
      const stage = `notice_${i + 1}`
      const email = renewalNoticeForManager(history.get(`${cycle.id}/${stage}`), employee.managerEmail, [])
      if (email?.status === "sent") {
        return [{ number: i + 1, date: email.sentAt ? new Date(email.sentAt).toLocaleString() : "Date unavailable", dateKey: calendarDate(email.sentAt), status: "Sent" }]
      }
      if (employee.manual || cycle.decision || !employee.isActive || cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) ||
          ["closed_renewed", "closed_not_renewed", "pending_google_update", "missed_before_portal"].includes(cycle.status) ||
          (due !== stage && (today > cycle.contractEnd || date > cycle.contractEnd || date <= today))) return []
      if (email && (email.status === "failed" || email.status === "pending")) {
        return [{ number: i + 1, date, dateKey: date, status: email.status === "failed" ? "Failed" : "Sending" }]
      }
      const status = employee.remindersPaused ? "Paused" : !employee.managerEmail ? "Missing manager" : due === stage ? "Due" : "Upcoming"
      return [{ number: i + 1, date, dateKey: date, status }]
    })
    const test = testByCycle.get(cycle.id)
    if (test) {
      for (const number of [1, 2, 3]) {
        const email = history.get(`${test.id}/notice_${number}`)
        if (email?.status === "sent") notices.push({ number, date: email.sentAt ? new Date(email.sentAt).toLocaleString() : "Date unavailable", dateKey: calendarDate(email.sentAt), status: "Test sent" })
      }
    }
    const result = cycle.decision ? cycle : employee.manual && test?.decision ? test : undefined
    const signed = Boolean(result?.newRenewalDate && (result === test || cycle.googleWritebackStatus === "completed"))
    const state = signed ? "signed" : result?.decision === "renew" ? "approved" : result?.decision === "not_renew" ? "rejected" : "pending"
    const personal = employee.manual && Boolean(test?.decision)
    const label = state === "signed" ? "Signed / renewed" : state === "approved" ? "Approved · awaiting signing" : state === "rejected" ? "Rejected" : "Awaiting decision"
    if (notificationStatus !== "all" && notificationStatus !== state &&
        !notices.some(n => n.status.toLowerCase() === notificationStatus && (notificationStatus === "sent" || state === "pending"))) return []
    const relevantDateField = dateField === "decisionAt" ? "reminderDate" : dateField
    const dateMatches = relevantDateField === "reminderDate" ? notices.some(n => inDateRange(n.dateKey))
      : inDateRange(relevantDateField === "contractEnd" ? cycle.contractEnd : employee[relevantDateField])
    if (datesInvalid || (dateFiltered && !dateMatches)) return []
    const next = notices.filter(n => !["Sent", "Test sent"].includes(n.status)).map(n => n.dateKey).sort()[0]
    const reminderDate = next || notices.map(n => n.dateKey).filter(Boolean).sort()[0] || ""
    return employee.manual || notices.length || result ? [{ ...row, notices, state, label, personal, reminderDate }] : []
  })
  notificationRows.sort((a, b) => {
    const field = sort?.field || "reminderDate"
    const value = (row: typeof notificationRows[number]) => field === "reminderDate" ? row.reminderDate : baseSortValue(row, field)
    return compareValues(value(a), value(b)) || collator.compare(a.employee.fullName, b.employee.fullName)
  })
  const decisions = rows.flatMap(row => {
    const entries = []
    const { cycle } = row
    if (cycle.decision && (decision === "all" || decision === cycle.decision)) {
      entries.push({ ...row, result: cycle, personal: false })
    }
    const test = testByCycle.get(cycle.id)
    if (test?.decision && (decision === "all" || decision === `test_${test.decision}`)) {
      entries.push({ ...row, result: test, personal: true })
    }
    return entries
  })
  const filteredDecisions = decisions.filter(row => {
    if (datesInvalid) return false
    if (!dateFiltered) return true
    const field = dateField === "reminderDate" ? "decisionAt" : dateField
    return inDateRange(field === "decisionAt" ? calendarDate(row.result.decisionAt) : field === "contractEnd" ? row.cycle.contractEnd : row.employee[field])
  })
  filteredDecisions.sort((a, b) => {
    if (!sort) return (b.result.decisionAt || "").localeCompare(a.result.decisionAt || "")
    const value = (row: typeof decisions[number]) => sort.field === "decisionAt" ? row.result.decisionAt || "" : baseSortValue(row, sort.field)
    return compareValues(value(a), value(b)) || collator.compare(a.employee.fullName, b.employee.fullName)
  })
  const failures = emailRecords.filter(n => n.status === "failed" && !n.cycleId.startsWith("preview-")).map(notice => {
    const cycle = data?.cycles.find(c => c.id === notice.cycleId)
    const employee = data?.employees.find(e => e.email === cycle?.employeeEmail)
    const resolved = !cycle || (notice.stage === "escalation" && (cycle.decision || employee?.remindersPaused)) ||
      (notice.stage === "hr_action_reminder" && (!cycle.decision || cycle.closedAt))
    const retryable = Boolean(cycle && employee?.isActive && !resolved && (notice.stage.startsWith("notice_")
      ? !employee.remindersPaused && managerRenewalStage(cycle, emailRecords, employee.managerEmail, [], today) === notice.stage &&
        renewalNoticeForManager(history.get(`${cycle.id}/${notice.stage}`), employee.managerEmail, [])?.id === notice.id
      : true))
    return { notice, employee: employee?.fullName || notice.cycleId, retryable }
  })
  const followups = (data?.cycles ?? []).flatMap(c => {
    const employee = data?.employees.find(e => e.email === c.employeeEmail)
    if (!employee?.isActive || ["closed_renewed", "closed_not_renewed", "missed_before_portal"].includes(c.status)) return []
    if (c.decision && !c.closedAt && today >= hrReminderDate(c.contractEnd)) {
      return [employee.fullName + " · Contract ends " + c.contractEnd + (c.decision === "renew" ? " · Signing follow-up due" : " · Rejection closure due")]
    }
    if (!c.decision && history.get(c.id + "/escalation")?.status === "sent") {
      const reason = history.get(c.id + "/notice_3")?.status === "sent"
        ? "Decision deadline passed"
        : "Contract ended before final notice delivery"
      return [employee.fullName + " · " + reason + " · Escalated to HR"]
    }
    return []
  })
  const sentCycles = new Set(emailRecords.filter(n => n.status === "sent" && n.stage.startsWith("notice_") && !n.cycleId.startsWith("preview-")).map(n => n.cycleId))
  const awaiting = (data?.cycles ?? []).filter(c => !c.decision && sentCycles.has(c.id)).length
  const attention = new Set(failures.filter(f => f.retryable).map(f => f.notice.cycleId))
  for (const cycle of data?.cycles ?? []) {
    const employee = data?.employees.find(e => e.email === cycle.employeeEmail)
    if (!employee?.isActive || cycle.closedAt) continue
    if (!employee.managerEmail || cycle.status === "overdue" || cycle.googleWritebackStatus === "failed" ||
        (cycle.decision && today >= hrReminderDate(cycle.contractEnd)) ||
        (!cycle.decision && history.get(cycle.id + "/escalation")?.status === "sent")) attention.add(cycle.id)
  }
  const showNotifications = tab === "notifications"
  const columns = ["Employee ID", "Employee", "Manager", "Department", ...(showNotifications
    ? ["Start date", "Last renewal", "Contract end", "Status", "Reminder delivery", "Delivery setting"]
    : ["Contract end", "Decision", "Decided by", "Decision date", "Comment", "HR follow-up"])]
  const columnKey = (heading: string) => `${tab}:${heading}`
  const columnWidth = (heading: string) => columnWidths[columnKey(heading)] ?? defaultColumnWidths[heading]
  function resizeColumn(heading: string, width: number) {
    setColumnWidths(previous => ({ ...previous, [columnKey(heading)]: Math.max(70, Math.round(width)) }))
  }
  const tabs = ["notifications", "decisions", "audit"] as const
  const departments = [...new Set(data?.employees.map(e => e.department).filter((v): v is string => Boolean(v)))].sort(collator.compare)
  const managers = [...new Set(data?.employees.map(e => e.managerEmail).filter((v): v is string => Boolean(v)))].sort(collator.compare)
  const dateOptions: DateField[] = [showNotifications ? "reminderDate" : "decisionAt", "contractEnd", "startDate", "lastRenewalDate"]
  const effectiveDateField = dateField === "decisionAt" && showNotifications ? "reminderDate" : dateField === "reminderDate" && !showNotifications ? "decisionAt" : dateField
  const shownCount = (showNotifications ? notificationRows : filteredDecisions).length

  return <main className="space-y-6 p-4 sm:p-6 lg:p-8">
    <header className="flex flex-wrap items-end justify-between gap-5">
      <div><h1 className="text-2xl font-bold tracking-tight">Contract Renewals</h1>
        <p className="mt-1 text-sm text-muted-foreground">Automatic runs at 09:00 and 15:00 Cairo time, Sunday–Thursday. Working hours are 09:00–17:00.</p>
      </div>
      {data?.canManage && <div className="flex gap-2">
        <Button variant="outline" disabled={busy !== null} onClick={() => void action("sync")}><RefreshCw />Sync directory</Button>
        <Button disabled={busy !== null} onClick={() => void action("run")}><Play />{data?.config.dryRun ? "Preview delivery" : "Run delivery"}</Button>
      </div>}
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>}
    <RenewalAlerts failures={failures} followups={followups} canManage={Boolean(data?.canManage)} reload={load} />
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={Users} label="Renewal-required" value={data?.employees.filter(e => !e.manual).length ?? 0} />
      <Metric icon={Clock3} label="Awaiting manager" value={awaiting} />
      <Metric icon={AlertTriangle} label="Needs attention" value={attention.size} />
      <Metric icon={MailCheck} label="Email records" value={emailRecords.length} />
    </section>
    <div role="tablist" aria-label="Contract renewals" className="flex gap-1 border-b">
      {tabs.map((key, index) => <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls={`panel-${key}`}
        aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => selectTab(key)}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
          event.preventDefault()
          const offset = event.key === "ArrowLeft" ? -1 : 1
          const next = tabs[event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + offset + tabs.length) % tabs.length]
          selectTab(next)
          document.getElementById(`tab-${next}`)?.focus()
        }}
        className="border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-muted-foreground aria-selected:border-primary aria-selected:text-primary">
        {key === "audit" ? "Notification audit" : title(key)}
      </button>)}
    </div>
    <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
      {showNotifications && data && <p className="text-sm text-muted-foreground">
        {data.config.dryRun ? "Preview delivery is enabled for this deployment." : "Live delivery is on for directory employees."}
      </p>}
      {tab === "audit" ? <NotificationAudit records={emailRecords} canManage={Boolean(data?.canManage)} reload={load} /> : <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4">
          <div><h2 className="font-semibold">{showNotifications ? "Renewal notifications" : "Renewal decisions"}</h2>
            {showNotifications && <p className="mt-1 text-xs text-muted-foreground">Last directory sync: {data?.sync.lastSuccessAt ? new Date(data.sync.lastSuccessAt).toLocaleString() : "Not yet run"}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {showNotifications && data?.canManage && <AddManualEmployee onAdded={async id => {
              setDepartment(""); setManager(""); setDateFrom(""); setDateTo(""); setNotificationStatus("pending"); setQuery(id)
              await load()
            }} />}
            {showNotifications && <label className="flex items-center gap-2 text-sm">Status
              <select className="rounded-md border bg-background p-2" value={notificationStatus} onChange={e => setNotificationStatus(e.target.value)}>
                <option value="pending">Awaiting decision</option><option value="all">All renewals</option>
                <option value="approved">Approved</option><option value="rejected">Rejected</option><option value="signed">Signed / renewed</option>
                <option value="due">Due</option><option value="upcoming">Upcoming</option><option value="sent">Sent</option><option value="paused">Paused</option><option value="failed">Failed delivery</option>
              </select>
            </label>}
            {!showNotifications && <label className="flex items-center gap-2 text-sm">Decision
              <select className="rounded-md border bg-background p-2" value={decision} onChange={e => setDecision(e.target.value as typeof decision)}>
                <option value="all">All decisions</option><option value="renew">Approved</option><option value="not_renew">Rejected</option>
                {testByCycle.size > 0 && <optgroup label="Personal tests"><option value="test_renew">Test approved</option><option value="test_not_renew">Test rejected</option></optgroup>}
              </select>
            </label>}
            <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-9 sm:w-72" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search employees" placeholder="Search employee, ID, manager…" />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3 border-b bg-muted/20 px-5 py-3 text-sm">
          <label className="grid gap-1">Department
            <select className="max-w-64 rounded-md border bg-background p-2" value={department} onChange={e => setDepartment(e.target.value)}>
              <option value="">All departments</option>{departments.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label className="grid gap-1">Manager
            <select className="max-w-64 rounded-md border bg-background p-2" value={manager} onChange={e => setManager(e.target.value)}>
              <option value="">All managers</option>{managers.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label className="grid gap-1">Date field
            <select className="rounded-md border bg-background p-2" value={effectiveDateField} onChange={e => setDateField(e.target.value as DateField)}>
              {dateOptions.map(v => <option key={v} value={v}>{dateLabels[v]}</option>)}
            </select>
          </label>
          <label className="grid gap-1">From<Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label>
          <label className="grid gap-1">To<Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} /></label>
          <label className="grid gap-1">Sort by
            <select className="rounded-md border bg-background p-2" value={sort?.field || (showNotifications ? "reminderDate" : "decisionAt")}
              onChange={e => setSort({ field: e.target.value as SortField, direction: "ascending" })}>
              <option value="fullName">Employee</option><option value="department">Department</option><option value="managerEmail">Manager</option>
              {dateOptions.map(v => <option key={v} value={v}>{dateLabels[v]}</option>)}
            </select>
          </label>
          <Button variant="outline" size="sm" aria-label="Reverse sort direction" onClick={() => setSort({
            field: sort?.field || (showNotifications ? "reminderDate" : "decisionAt"),
            direction: (sort?.direction || (showNotifications ? "ascending" : "descending")) === "ascending" ? "descending" : "ascending",
          })}>{(sort?.direction || (showNotifications ? "ascending" : "descending")) === "ascending" ? "Ascending" : "Descending"}</Button>
          <Button variant="ghost" size="sm" onClick={() => {
            setDepartment(""); setManager(""); setDateFrom(""); setDateTo(""); setQuery(""); setSort(null); setDecision("all"); setNotificationStatus("pending")
          }}>Reset filters</Button>
          <p className="w-full text-xs text-muted-foreground" role="status">
            {datesInvalid ? "Choose an end date on or after the start date." : `${shownCount} renewal${shownCount === 1 ? "" : "s"} shown`}
          </p>
        </div>
        <div className="overflow-x-auto"><table className="min-w-full table-fixed text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_td]:break-words" style={{ width: columns.reduce((total, heading) => total + columnWidth(heading), 0) }}>
          <colgroup>{columns.map(heading => <col key={heading} style={{ width: columnWidth(heading) }} />)}</colgroup>
          <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{columns.map(heading => {
            const fields: Record<string, SortField> = { Department: "department", Manager: "managerEmail", Employee: "fullName", "Start date": "startDate", "Last renewal": "lastRenewalDate", "Contract end": "contractEnd", "Reminder delivery": "reminderDate", "Decision date": "decisionAt" }
            const field = fields[heading]
            const active = Boolean(field) && sort?.field === field
            return <th key={heading} scope="col" className="group relative px-4 py-3" aria-sort={active ? sort?.direction : undefined}>
              {field ? <button type="button" onClick={() => toggleSort(field)} aria-label={`Sort by ${heading}`} className="inline-flex items-center gap-1">
                {heading}{active ? (sort?.direction === "ascending" ? <ArrowUp size={14} /> : <ArrowDown size={14} />) : <ArrowUpDown size={14} />}
              </button> : heading}
              <span role="separator" tabIndex={0} aria-orientation="vertical" aria-label={`Resize ${heading} column`} aria-valuemin={70} aria-valuenow={columnWidth(heading)}
                className="absolute right-0 top-0 z-10 flex h-full w-3 cursor-col-resize touch-none items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onPointerDown={event => {
                  event.preventDefault()
                  event.currentTarget.setPointerCapture(event.pointerId)
                  event.currentTarget.dataset.startX = String(event.clientX)
                  event.currentTarget.dataset.startWidth = String(event.currentTarget.closest("th")?.getBoundingClientRect().width ?? columnWidth(heading))
                }}
                onPointerMove={event => {
                  if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
                  resizeColumn(heading, Number(event.currentTarget.dataset.startWidth) + event.clientX - Number(event.currentTarget.dataset.startX))
                }}
                onKeyDown={event => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
                  event.preventDefault()
                  resizeColumn(heading, columnWidth(heading) + (event.key === "ArrowRight" ? 10 : -10))
                }}>
                <span className="h-5 w-px bg-border group-hover:bg-primary" />
              </span>
            </th>
          })}</tr></thead>
          <tbody className="divide-y">
            {showNotifications ? notificationRows.map(({ cycle, employee, notices, state, label, personal }) => <tr key={cycle.id}>
              <EmployeeCells employee={employee} /><td>{employee.startDate || "—"}</td><td>{employee.lastRenewalDate || "—"}</td><td>{cycle.contractEnd}</td>
              <td><strong>{employee.manual && state === "pending" ? (testByCycle.has(cycle.id) ? "Awaiting test decision" : "Ready to test") : notices.some(n => n.status === "Failed") && state === "pending" ? "Delivery failed" : label}</strong>
                {personal && <p className="text-xs text-muted-foreground">Personal test</p>}
                {state !== "pending" && <button type="button" className="block text-xs text-primary underline underline-offset-4" onClick={() => selectTab("decisions")}>View decision</button>}
              </td>
              <td>{employee.manual && !notices.length && <span className="text-xs">On demand</span>}<ul className="space-y-1 whitespace-nowrap text-xs">{notices.map(n =>
                <li key={`${n.number}-${n.status}`}>Notice {n.number} · <strong>{n.status}</strong> · {n.date}</li>)}</ul></td>
              <td>{employee.manual ? <div className="grid justify-items-start gap-1">
                {data?.canTest && state === "pending" && <DeliveryTest cycleId={cycle.id} reload={load} />}
                {data?.canManage && <DeleteManualRecord cycleId={cycle.id} name={employee.fullName} reload={load} />}
              </div> : cycle.decision ? <span className="text-xs">Reminders stopped</span> : <select aria-label={`Reminder delivery for ${employee.fullName}`} className="rounded-md border bg-background p-1.5"
                value={employee.remindersPaused ? "paused" : "automatic"} disabled={busy !== null || !data?.canManage}
                onChange={e => void changeDelivery(employee.email, e.target.value === "paused")}>
                <option value="automatic">Automatic</option><option value="paused">Paused</option>
              </select>}</td>
            </tr>) : filteredDecisions.map(({ cycle, employee, result, personal }) => <tr key={result.id}>
              <EmployeeCells employee={employee} /><td>{cycle.contractEnd}</td>
              <td><strong className={result.decision === "renew" ? "text-teal-700 dark:text-teal-300" : "text-red-700 dark:text-red-300"}>{result.decision === "renew" ? "Approved" : "Rejected"}</strong>
                {personal && <p className="text-xs text-muted-foreground">Personal test</p>}
                {!personal && cycle.decisionSource === "hr_import" && <p className="text-xs text-muted-foreground">Recorded by HR</p>}</td>
              <td>{result.decisionBy || "—"}</td><td>{result.decisionAt ? new Date(result.decisionAt).toLocaleString() : "—"}</td>
              <td className="min-w-40 whitespace-pre-wrap break-words">{result.decisionComment || "—"}</td>
              <td>{personal && !data?.canTest ? null : personal ? <RenewalDecision key={result.id} personal cycle={{ ...cycle, ...result, pendingRenewalDate: undefined, newRenewalDate: result.newRenewalDate, closedAt: result.closedAt, closedBy: result.closedBy, googleWritebackStatus: undefined, googleWritebackError: undefined, closureAction: result.closureAction, closureDate: result.closureDate }} employeeName={employee.fullName} writeback={false} reload={load} /> : <RenewalDecision cycle={cycle} employeeName={employee.fullName} writeback={Boolean(data?.config.writeback)} canManage={Boolean(data?.canManage)} reload={load}
                outcome={history.get(`${cycle.id}/${cycle.decision === "renew" ? "renewal_approved" : "renewal_rejected"}`)?.status} />}
                {employee.manual && data?.canManage && <DeleteManualRecord cycleId={cycle.id} decisionId={result.id} name={employee.fullName} reload={load} />}</td>
            </tr>)}
            {(showNotifications ? notificationRows : filteredDecisions).length === 0 && <tr><td colSpan={columns.length} className="h-24 text-center text-muted-foreground">
              {!data ? "Loading renewals…" : showNotifications ? "No sent or upcoming reminders match this view." : "No approved or rejected renewals match this view."}
            </td></tr>}
          </tbody>
        </table></div>
      </section>}
    </div>
  </main>
}

function EmployeeCells({ employee }: { employee: Employee }) {
  return <><td>{employee.employeeId || "—"}</td><td className="font-semibold">{employee.fullName}{employee.manual && <span className="block text-xs font-normal text-muted-foreground">Manual test employee</span>}</td>
    <td>{employee.managerEmail || "Missing manager"}</td><td>{employee.department || "—"}</td></>
}

const auditTime = (n: Notice) => n.sentAt || n.lastAttemptAt || ""
function NotificationAudit({ records, canManage, reload }: { records: Notice[]; canManage: boolean; reload: () => Promise<void> }) {
  const [requestedPage, setPage] = useState(1)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState("")
  const sorted = [...records].sort((a, b) => auditTime(b).localeCompare(auditTime(a)) || b.id.localeCompare(a.id))
  const pages = Math.max(1, Math.ceil(sorted.length / 10))
  const page = Math.min(requestedPage, pages)
  const latest = sorted.slice((page - 1) * 10, page * 10)
  const testCount = records.filter(isTestEmailLog).length
  async function clearTests() {
    if (!window.confirm(`Delete all ${testCount} test and dry-run email records visible in this audit? Live delivery records and renewal decisions will be kept.`)) return
    setDeleting(true)
    setMessage("")
    try {
      const response = await fetch("/api/contract-renewals", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_test_email_logs" }) })
      if (!response.ok) throw new Error("Could not clear test logs.")
      const { deleted } = await response.json()
      await reload()
      setPage(1)
      setMessage(`Cleared ${deleted} test and dry-run email records.`)
    } catch {
      setMessage("Refresh the audit to check which records remain.")
    } finally { setDeleting(false) }
  }
  return <section className="overflow-hidden rounded-xl border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
      <h2 className="font-semibold">Notification audit</h2>
      {canManage && <Button size="sm" variant="outline" onClick={() => void clearTests()} disabled={deleting || !testCount}>
        {deleting ? "Clearing…" : "Clear test logs"}
      </Button>}
    </div>
    {message && <p role="status" className="px-5 pt-3 text-sm">{message}</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm [&_th]:px-4 [&_th]:py-3 [&_td]:px-4 [&_td]:py-3">
      <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{["Time", "Notification", "Recipient", "HR copy", "Result"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody className="divide-y">{latest.map(n => <tr key={n.id}><td>{auditTime(n) ? new Date(auditTime(n)).toLocaleString() : "—"}</td><td>{n.cycleId.startsWith("preview-") && "[TEST] "}{title(n.stage)}</td>
        <td>{n.to}</td><td>{n.cc.join(", ") || "—"}</td><td>{title(n.status)}</td></tr>)}
        {!latest.length && <tr><td colSpan={5} className="text-center">No notification deliveries recorded.</td></tr>}
      </tbody>
    </table></div>
    {sorted.length > 0 && <nav aria-label="Notification audit pages" className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
      <span className="mr-auto text-sm text-muted-foreground" aria-live="polite">Page {page} of {pages} · {sorted.length} records</span>
      <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <Button size="sm" variant="outline" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</Button>
    </nav>}
  </section>
}

function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return <div className="rounded-xl border bg-card p-4 shadow-sm"><div className="flex items-center justify-between gap-3">
    <p className="text-sm font-medium text-muted-foreground">{label}</p><Icon className="h-4 w-4 text-teal-700" />
  </div><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></div>
}
