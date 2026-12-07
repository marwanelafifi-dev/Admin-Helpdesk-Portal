"use client"
import { RenewalDecision } from "./RenewalDecision"
import { dueStage, todayCairo, type RenewalCycle, type RenewalTest } from "@/lib/contractRenewals"
import { DeliveryTest } from "./DeliveryTest"
import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, Clock3, MailCheck, Play, RefreshCw, Search, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Employee = { isActive: boolean; email: string; fullName: string; employeeId?: string; department?: string; managerEmail?: string; startDate?: string; lastRenewalDate?: string; remindersPaused: boolean }
type Notice = { id: string; cycleId: string; stage: string; sentAt?: string; to: string; cc: string[]; channel: string; status: string }
type Data = { tests: RenewalTest[]; employees: Employee[]; cycles: RenewalCycle[]; notifications: Notice[]; sync: { lastSuccessAt?: string }; config: { dryRun: boolean; writeback: boolean } }
type SortField = "department" | "managerEmail"
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true })
const title = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase())
export default function ContractRenewalsPage() {
  const [tab, setTab] = useState<"notifications" | "decisions">("notifications")
  useEffect(() => {
    const readTab = () => setTab(new URLSearchParams(window.location.search).get("tab") === "decisions" ? "decisions" : "notifications")
    readTab()
    window.addEventListener("popstate", readTab)
    return () => window.removeEventListener("popstate", readTab)
  }, [])
  function selectTab(next: typeof tab) {
    const url = new URL(window.location.href)
    url.searchParams.set("tab", next)
    window.history.replaceState(window.history.state, "", url)
    setTab(next)
  }
  const [decision, setDecision] = useState<"all" | "renew" | "not_renew" | "test_renew" | "test_not_renew">("all")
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
    return () => window.removeEventListener("focus", refresh)
  }, [])
  const action = async (value: "sync" | "run") => { setBusy(value); setError(""); try { const response = await fetch("/api/contract-renewals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: value }) }); const body = await response.json(); if (!response.ok) throw new Error(body.error); await load() } catch (cause) { setError(cause instanceof Error ? cause.message : "Action failed") } finally { setBusy(null) } }
  const rows = useMemo(() => {
    const employees = new Map(data?.employees.map(employee => [employee.email, employee]))
    const search = query.trim().toLowerCase()
    const matches = (data?.cycles ?? []).flatMap(cycle => {
      const employee = employees.get(cycle.employeeEmail)
      if (!employee) return []
      const fields = [employee.fullName, employee.employeeId, employee.department, employee.managerEmail]
      return fields.join(" ").toLowerCase().includes(search) ? [{ cycle, employee }] : []
    })
    if (!sort) return matches
    return matches.sort((a, b) => {
      const left = a.employee[sort.field]?.trim() || ""
      const right = b.employee[sort.field]?.trim() || ""
      if (Boolean(left) !== Boolean(right)) return left ? -1 : 1
      const order = collator.compare(left, right)
      return (sort.direction === "ascending" ? order : -order) || collator.compare(a.employee.fullName, b.employee.fullName)
    })
  }, [data, query, sort])
  const testByCycle = new Map(data?.tests?.map(test => [test.cycleId, test]))
  const choices = (data?.cycles ?? []).flatMap(cycle => {
    const employee = data?.employees.find(e => e.email === cycle.employeeEmail)
    if (!employee?.isActive || cycle.baseDate !== (employee.lastRenewalDate || employee.startDate)) return []
    return [{ id: cycle.id, label: [employee.fullName, employee.employeeId || employee.email].join(" · ") }]
  }).sort((a, b) => collator.compare(a.label, b.label))
  const emailRecords = (data?.notifications ?? []).filter(n => n.channel === "email")
  const history = new Map(emailRecords.map(n => [`${n.cycleId}/${n.stage}`, n]))
  const today = todayCairo()
  const notificationRows = rows.flatMap(row => {
    const { cycle, employee } = row
    const due = dueStage(cycle, today)
    const notices = [cycle.notice1, cycle.notice2, cycle.notice3].flatMap((date, i) => {
      const stage = `notice_${i + 1}`
      const email = history.get(`${cycle.id}/${stage}`)
      if (email?.status === "sent") {
        return [{ number: i + 1, date: email.sentAt ? new Date(email.sentAt).toLocaleString() : "Date unavailable", status: "Sent" }]
      }
      if (cycle.decision || !employee.isActive || cycle.baseDate !== (employee.lastRenewalDate || employee.startDate) ||
          ["closed_renewed", "closed_not_renewed", "pending_google_update", "missed_before_portal"].includes(cycle.status) ||
          today >= cycle.contractEnd || date >= cycle.contractEnd || (date <= today && due !== stage)) return []
      if (email && email.status !== "dry_run") return []
      const status = employee.remindersPaused ? "Paused" : !employee.managerEmail ? "Missing manager" : due === stage ? "Due" : "Upcoming"
      return [{ number: i + 1, date, status }]
    })
    const test = testByCycle.get(cycle.id)
    if (test) {
      for (const number of [1, 2, 3]) {
        const email = history.get(`${test.id}/notice_${number}`)
        if (email?.status === "sent") notices.push({ number, date: email.sentAt ? new Date(email.sentAt).toLocaleString() : "Date unavailable", status: "Test sent" })
      }
    }
    return notices.length ? [{ ...row, notices }] : []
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
  if (!sort) decisions.sort((a, b) => (b.result.decisionAt || "").localeCompare(a.result.decisionAt || ""))
  const awaiting = (data?.cycles ?? []).filter(c => !c.decision && c.status.includes("notice_")).length
  const overdue = (data?.cycles ?? []).filter(c => c.status === "overdue").length
  const missing = (data?.employees ?? []).filter(e => !e.managerEmail).length
  const showNotifications = tab === "notifications"
  const columns = ["Employee ID", "Employee", "Manager", "Department", ...(showNotifications
    ? ["Start date", "Last renewal", "Contract end", "Reminder delivery", "Delivery setting"]
    : ["Contract end", "Decision", "Decided by", "Decision date", "Comment", "HR follow-up"])]
  const tabs = ["notifications", "decisions"] as const

  return <main className="space-y-6 p-4 sm:p-6 lg:p-8">
    <header className="flex flex-wrap items-end justify-between gap-5">
      <div><h1 className="text-2xl font-bold tracking-tight">Contract Renewals</h1>
        <p className="mt-1 text-sm text-muted-foreground">Renewal reminders are scheduled Sunday through Thursday.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" disabled={busy !== null} onClick={() => void action("sync")}><RefreshCw />Sync directory</Button>
        <Button disabled={busy !== null} onClick={() => void action("run")}><Play />{data?.config.dryRun ? "Preview delivery" : "Run delivery"}</Button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{error}</p>}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={Users} label="Renewal-required" value={data?.employees.length ?? 0} />
      <Metric icon={Clock3} label="Awaiting manager" value={awaiting} />
      <Metric icon={AlertTriangle} label="Needs attention" value={overdue + missing} />
      <Metric icon={MailCheck} label="Email records" value={emailRecords.length} />
    </section>
    <div role="tablist" aria-label="Contract renewals" className="flex gap-1 border-b">
      {tabs.map((key, index) => <button key={key} type="button" role="tab" id={`tab-${key}`} aria-controls={`panel-${key}`}
        aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => selectTab(key)}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
          event.preventDefault()
          const next = tabs[event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index]
          selectTab(next)
          document.getElementById(`tab-${next}`)?.focus()
        }}
        className="border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-muted-foreground aria-selected:border-primary aria-selected:text-primary">
        {key === "notifications" ? "Notifications" : "Decisions"}
      </button>)}
    </div>
    <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
      {showNotifications && <>
        <DeliveryTest choices={choices} reload={load} disabled={!data || busy !== null} />
        {data?.config.dryRun && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><strong>Test mode is on.</strong> Batch runs record previews. Personal tests send to your account.</p>}
      </>}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4">
          <div><h2 className="font-semibold">{showNotifications ? "Renewal notifications" : "Renewal decisions"}</h2>
            {showNotifications && <p className="mt-1 text-xs text-muted-foreground">Last directory sync: {data?.sync.lastSuccessAt ? new Date(data.sync.lastSuccessAt).toLocaleString() : "Not yet run"}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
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
        <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-sm [&_td]:px-4 [&_td]:py-3">
          <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{columns.map(heading => {
            const field = heading === "Department" ? "department" : heading === "Manager" ? "managerEmail" : null
            const active = field !== null && sort?.field === field
            return <th key={heading} scope="col" className="px-4 py-3" aria-sort={active ? sort.direction : undefined}>
              {field ? <button type="button" onClick={() => toggleSort(field)} aria-label={`Sort by ${heading}`} className="inline-flex items-center gap-1">
                {heading}{active ? (sort.direction === "ascending" ? <ArrowUp size={14} /> : <ArrowDown size={14} />) : <ArrowUpDown size={14} />}
              </button> : heading}
            </th>
          })}</tr></thead>
          <tbody className="divide-y">
            {showNotifications ? notificationRows.map(({ cycle, employee, notices }) => <tr key={cycle.id}>
              <EmployeeCells employee={employee} /><td>{employee.startDate || "—"}</td><td>{employee.lastRenewalDate || "—"}</td><td>{cycle.contractEnd}</td>
              <td><ul className="space-y-1 whitespace-nowrap text-xs">{notices.map(n =>
                <li key={`${n.number}-${n.status}`}>Notice {n.number} · <strong>{n.status}</strong> · {n.date}</li>)}</ul></td>
              <td><select aria-label={`Reminder delivery for ${employee.fullName}`} className="rounded-md border bg-background p-1.5"
                value={employee.remindersPaused ? "paused" : "automatic"} disabled={busy !== null}
                onChange={e => void changeDelivery(employee.email, e.target.value === "paused")}>
                <option value="automatic">Automatic</option><option value="paused">Paused</option>
              </select></td>
            </tr>) : decisions.map(({ cycle, employee, result, personal }) => <tr key={result.id}>
              <EmployeeCells employee={employee} /><td>{cycle.contractEnd}</td>
              <td><strong className={result.decision === "renew" ? "text-teal-700 dark:text-teal-300" : "text-red-700 dark:text-red-300"}>{result.decision === "renew" ? "Approved" : "Rejected"}</strong>
                {personal && <p className="text-xs text-muted-foreground">Personal test</p>}</td>
              <td>{result.decisionBy || "—"}</td><td>{result.decisionAt ? new Date(result.decisionAt).toLocaleString() : "—"}</td>
              <td className="min-w-40 whitespace-pre-wrap break-words">{result.decisionComment || "—"}</td>
              <td>{personal ? <RenewalDecision key={result.id} personal cycle={{ ...cycle, ...result, pendingRenewalDate: undefined, newRenewalDate: result.newRenewalDate, closedAt: result.closedAt, closedBy: result.closedBy, googleWritebackStatus: undefined, googleWritebackError: undefined }} employeeName={employee.fullName} writeback={false} reload={load} /> : <RenewalDecision cycle={cycle} employeeName={employee.fullName} writeback={Boolean(data?.config.writeback)} reload={load}
                outcome={history.get(`${cycle.id}/${cycle.decision === "renew" ? "renewal_approved" : "renewal_rejected"}`)?.status} />}</td>
            </tr>)}
            {(showNotifications ? notificationRows : decisions).length === 0 && <tr><td colSpan={columns.length} className="h-24 text-center text-muted-foreground">
              {!data ? "Loading renewals…" : showNotifications ? "No sent or upcoming reminders match this view." : "No approved or rejected renewals match this view."}
            </td></tr>}
          </tbody>
        </table></div>
      </section>
      {showNotifications && <NotificationAudit records={emailRecords} />}
    </div>
  </main>
}

function EmployeeCells({ employee }: { employee: Employee }) {
  return <><td>{employee.employeeId || "—"}</td><td className="font-semibold">{employee.fullName}</td>
    <td>{employee.managerEmail || "Missing manager"}</td><td>{employee.department || "—"}</td></>
}

function NotificationAudit({ records }: { records: Notice[] }) {
  const latest = [...records].sort((a, b) => (b.sentAt || "").localeCompare(a.sentAt || "")).slice(0, 50)
  return <section className="overflow-hidden rounded-xl border bg-card">
    <h2 className="border-b px-5 py-4 font-semibold">Notification audit</h2>
    <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm [&_th]:px-4 [&_th]:py-3 [&_td]:px-4 [&_td]:py-3">
      <thead className="bg-muted/50 text-xs text-muted-foreground"><tr>{["Time", "Notification", "Recipient", "HR copy", "Result"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody className="divide-y">{latest.map(n => <tr key={n.id}><td>{n.sentAt ? new Date(n.sentAt).toLocaleString() : "—"}</td><td>{n.cycleId.startsWith("preview-") && "[TEST] "}{title(n.stage)}</td>
        <td>{n.to}</td><td>{n.cc.join(", ") || "—"}</td><td>{title(n.status)}</td></tr>)}
        {!latest.length && <tr><td colSpan={5} className="text-center">No notification deliveries recorded.</td></tr>}
      </tbody>
    </table></div>
  </section>
}

function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return <div className="rounded-xl border bg-card p-4 shadow-sm"><div className="flex items-center justify-between gap-3">
    <p className="text-sm font-medium text-muted-foreground">{label}</p><Icon className="h-4 w-4 text-teal-700" />
  </div><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></div>
}
