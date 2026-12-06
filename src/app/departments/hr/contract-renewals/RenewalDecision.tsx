"use client"

import { useState } from "react"
import type { RenewalCycle } from "@/lib/contractRenewals"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function RenewalDecision({ cycle, employeeName, outcome, writeback, reload }: {
  cycle: RenewalCycle; employeeName: string; outcome?: string; writeback: boolean; reload: () => Promise<void>
}) {
  const [date, setDate] = useState(cycle.newRenewalDate || "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  if (!cycle.decision) return <span>{cycle.status.replaceAll("_", " ")}</span>
  const approved = cycle.decision === "renew"
  async function save(action: "set_last_renewal_date" | "retry_outcome") {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/contract-renewals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, cycleId: cycle.id, date: cycle.newRenewalDate || date }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || "Could not save the change.")
      await reload()
    } catch (e) { setError(e instanceof Error ? e.message : "Refresh the queue and try again.") }
    finally { setBusy(false) }
  }
  return <div className="min-w-52 space-y-2">
    <strong className={approved ? "text-teal-700 dark:text-teal-300" : "text-red-700 dark:text-red-300"}>
      {approved ? "Renewal approved" : "Renewal rejected"}
    </strong>
    <p className="text-xs">{cycle.decisionBy}{cycle.decisionAt && ` · ${new Date(cycle.decisionAt).toLocaleString()}`}</p>
    {cycle.decisionComment && <p className="whitespace-pre-wrap break-words">{cycle.decisionComment}</p>}
    {outcome && <p className="text-xs">HR email · {outcome.replaceAll("_", " ")}</p>}
    {outcome === "failed" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void save("retry_outcome")}>Retry HR email</Button>}
    {approved && (cycle.newRenewalDate ? <>
      <p>Last renewal date saved · {cycle.newRenewalDate}</p>
      {cycle.googleWritebackStatus !== "completed" && <p className="text-xs">Google Directory update {cycle.googleWritebackStatus === "failed" ? "failed" : "pending"}.</p>}
      {writeback && cycle.googleWritebackStatus !== "completed" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void save("set_last_renewal_date")}>Update Google Directory</Button>}
    </> : <form onSubmit={event => { event.preventDefault(); void save("set_last_renewal_date") }} className="space-y-1">
      <label htmlFor={`renewal-date-${cycle.id}`}>New last renewal date</label>
      <Input type="date" required id={`renewal-date-${cycle.id}`} aria-label={`New last renewal date for ${employeeName}`} value={date} onChange={e => setDate(e.target.value)} />
      <Button size="sm" disabled={busy || !date}>Save date</Button>
    </form>)}
    {error && <p role="alert">{error}</p>}
  </div>
}
