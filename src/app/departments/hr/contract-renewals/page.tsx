"use client"
import { RenewalDecision } from "./RenewalDecision"
import type { RenewalCycle, RenewalTest } from "@/lib/contractRenewals"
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
  const visibleRows = decision === "all" ? rows : rows.filter(({ cycle }) => decision.startsWith("test_")
    ? testByCycle.get(cycle.id)?.decision === decision.slice(5)
    : cycle.decision === decision)
  const awaiting = rows.filter((row) => row.cycle.status.includes("notice_")).length; const overdue = rows.filter((row) => row.cycle.status === "overdue").length; const missing = rows.filter((row) => !row.employee?.managerEmail).length
  return <main className="space-y-6 p-4 sm:p-6 lg:p-8"><header className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Contract Renewals</h1><p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">A controlled delivery queue for renewal-required employees. Notifications are sent Sunday through Thursday.</p></div><div className="flex gap-2"><Button variant="outline" disabled={busy !== null} onClick={() => void action("sync")}><RefreshCw className={busy === "sync" ? "animate-spin" : ""} />Sync directory</Button><Button disabled={busy !== null} onClick={() => void action("run")}><Play />{data?.config.dryRun ? "Preview delivery" : "Run delivery"}</Button></div></header><DeliveryTest choices={choices} reload={load} disabled={!data || busy !== null} />{data?.config.dryRun && <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><AlertTriangle className="h-4 w-4" /><span><strong>Test mode is on.</strong> Delivery runs are recorded below but no email is sent.</span></div>}{error && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}<section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Metric icon={Users} label="Renewal-required" value={String(data?.employees.length ?? 0)} /><Metric icon={Clock3} label="Awaiting manager" value={String(awaiting)} /><Metric icon={AlertTriangle} label="Needs attention" value={String(overdue + missing)} /><Metric icon={MailCheck} label="Email records" value={String((data?.notifications ?? []).filter((notice) => notice.channel === "email").length)} /></section><section className="overflow-hidden rounded-xl border bg-white dark:bg-slate-950"><div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4"><div><h2 className="font-semibold">Renewal delivery queue</h2><p className="mt-1 text-xs text-slate-500">Last directory sync: {data?.sync.lastSuccessAt ? new Date(data.sync.lastSuccessAt).toLocaleString() : "Not yet run"}</p></div><div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
      <label className="flex items-center gap-2 text-sm">Manager decision
        <select className="rounded-md border bg-background px-2 py-2" value={decision} onChange={event => setDecision(event.target.value as typeof decision)}>
          <option value="all">All decisions</option><option value="renew">Approved</option><option value="not_renew">Rejected</option>
          {testByCycle.size > 0 && <optgroup label="Personal tests"><option value="test_renew">Test approved</option><option value="test_not_renew">Test rejected</option></optgroup>}
        </select>
      </label>
      <div className="relative w-full sm:w-80"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee, ID, manager…" /></div></div></div><div className="overflow-x-auto"><table className="w-full min-w-[1320px] text-left text-sm"><thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900"><tr>{["Employee ID","Employee","Manager","Department","Start date","Last renewal","Contract end","Notification plan","Delivery","Status"].map((heading) => {
      const field = heading === "Department" ? "department" : heading === "Manager" ? "managerEmail" : null
      const active = field !== null && sort?.field === field
      return <th key={heading} scope="col" className="px-4 py-3" aria-sort={active ? sort.direction : undefined}>
        {field ? <button type="button" onClick={() => toggleSort(field)} aria-label={`Sort by ${heading}`}
          className="inline-flex items-center gap-1 rounded hover:text-teal-700 focus-visible:outline focus-visible:outline-2">
          {heading}{active ? (sort.direction === "ascending" ? <ArrowUp size={14} /> : <ArrowDown size={14} />) : <ArrowUpDown size={14} />}
        </button> : heading}
      </th>
    })}</tr></thead><tbody className="divide-y">{visibleRows.map(({ cycle, employee }) => <tr key={cycle.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/60"><td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">{employee?.employeeId || "—"}</td><td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{employee?.fullName}</td><td className="px-4 py-3">{employee?.managerEmail || <span className="font-medium text-amber-700">Missing manager</span>}</td><td className="px-4 py-3">{employee?.department || "—"}</td><td className="px-4 py-3 tabular-nums">{employee?.startDate || "—"}</td><td className="px-4 py-3 tabular-nums">{employee?.lastRenewalDate || "—"}</td><td className="px-4 py-3 tabular-nums font-medium">{cycle.contractEnd}</td><td className="px-4 py-3 text-xs leading-5"><span className="block">1st: {cycle.notice1}</span><span className="block">2nd: {cycle.notice2}</span><span className="block">3rd: {cycle.notice3}</span></td><td className="px-4 py-3">{employee && <select
      aria-label={`Reminder delivery for ${employee.fullName}`}
      className="rounded-md border bg-background px-2 py-1 text-sm text-foreground"
      value={employee.remindersPaused ? "paused" : "automatic"}
      disabled={busy !== null}
      onChange={event => void changeDelivery(employee.email, event.target.value === "paused")}
    ><option value="automatic">Automatic</option><option value="paused">Paused</option></select>}</td><td className="px-4 py-3"><PersonalTestStatus test={testByCycle.get(cycle.id)} /><RenewalDecision cycle={cycle} employeeName={employee.fullName} writeback={Boolean(data?.config.writeback)} reload={load} outcome={data?.notifications.find(n => n.cycleId === cycle.id && n.stage.startsWith("renewal_"))?.status} /></td></tr>)}{visibleRows.length === 0 && <tr><td colSpan={10} className="px-4 py-14 text-center text-slate-500">No renewal-required employees match this view.</td></tr>}</tbody></table></div></section><section className="overflow-hidden rounded-xl border bg-white dark:bg-slate-950"><div className="border-b px-5 py-4"><h2 className="font-semibold">Notification audit</h2><p className="mt-1 text-xs text-slate-500">Live reminders and decision emails copy active Si-Ware People Team members. Personal test emails go only to the test account.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900"><tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">Notification</th><th className="px-4 py-3">Recipient</th><th className="px-4 py-3">HR copy</th><th className="px-4 py-3">Result</th></tr></thead><tbody className="divide-y">{(data?.notifications ?? []).filter((notice) => notice.channel === "email").sort((a,b) => (b.sentAt || "").localeCompare(a.sentAt || "")).slice(0, 50).map((notice) => <tr key={notice.id}><td className="px-4 py-3">{notice.sentAt ? new Date(notice.sentAt).toLocaleString() : "—"}</td><td className="px-4 py-3">{notice.cycleId.startsWith("preview-") ? "[TEST] " : ""}{title(notice.stage)}</td><td className="px-4 py-3">{notice.to}</td><td className="px-4 py-3">{notice.cc.join(", ") || "—"}</td><td className="px-4 py-3"><span className="font-medium">{title(notice.status)}</span></td></tr>)}{!(data?.notifications ?? []).some((notice) => notice.channel === "email") && <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">No notification tests or deliveries have been recorded.</td></tr>}</tbody></table></div></section></main>
}
function Metric({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: string }) { return <div className="rounded-xl border bg-white p-4 shadow-sm dark:bg-slate-950"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p><Icon className="h-4 w-4 text-teal-600" /></div><p className="mt-2 text-2xl font-bold tabular-nums text-slate-950 dark:text-white">{value}</p></div> }

function PersonalTestStatus({ test }: { test?: RenewalTest }) {
  if (!test) return null
  const status = test.decision === "renew" ? "Approved" : test.decision === "not_renew" ? "Rejected" : "Awaiting decision"
  return <div className="mb-2 min-w-44 border-b pb-2">
    <strong>Personal test · {status}</strong>
    {test.decisionAt && <p className="text-xs">{new Date(test.decisionAt).toLocaleString()}</p>}
    {test.decisionComment && <p className="whitespace-pre-wrap break-words">{test.decisionComment}</p>}
  </div>
}
