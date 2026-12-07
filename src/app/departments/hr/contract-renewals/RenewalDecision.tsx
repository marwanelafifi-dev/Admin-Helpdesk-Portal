"use client"

import { useState } from "react"
import type { RenewalCycle } from "@/lib/contractRenewals"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function RenewalDecision({ cycle, employeeName, outcome, writeback, reload }: {
  cycle: RenewalCycle; employeeName: string; outcome?: string; writeback: boolean; reload: () => Promise<void>
}) {
  const [date, setDate] = useState(cycle.pendingRenewalDate || cycle.newRenewalDate || "")
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  if (!cycle.decision) return null
  const approved = cycle.decision === "renew"
  async function save(action: "set_last_renewal_date" | "retry_outcome") {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/contract-renewals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, cycleId: cycle.id, date: cycle.pendingRenewalDate || cycle.newRenewalDate || date }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || "Could not save the change.")
      await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refresh the queue and try again.")
      await reload().catch(() => {})
    }
    finally { setBusy(false) }
  }
  return <div className="min-w-52 space-y-2">
    {outcome && <p className="text-xs">HR email · {outcome.replaceAll("_", " ")}</p>}
    {outcome === "failed" && <Button size="sm" variant="outline" disabled={busy} onClick={() => void save("retry_outcome")}>Retry HR email</Button>}
    {approved && (cycle.newRenewalDate && cycle.googleWritebackStatus === "completed" ? <>
      <p className="font-semibold text-teal-700 dark:text-teal-300">Contract signed / renewed</p>
      <p>Renewal date · <time dateTime={cycle.newRenewalDate}>{cycle.newRenewalDate}</time></p>
      {cycle.closedAt && <p className="text-xs">Recorded · <time dateTime={cycle.closedAt}>{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" }).format(new Date(cycle.closedAt))}</time> · Cairo</p>}
      <p className="break-words text-xs">{cycle.closedBy}</p>
      <p className="text-xs">Google Directory and portal updated.</p>
    </> : <>
      <p className="text-sm">Awaiting signed contract</p>
      {!writeback && <p className="text-xs">Google Directory write access must be enabled to complete this step.</p>}
      {cycle.googleWritebackError && <p className="text-xs text-red-700">{cycle.googleWritebackError}</p>}
      {(editing || cycle.pendingRenewalDate || cycle.newRenewalDate) ? <form onSubmit={event => { event.preventDefault(); void save("set_last_renewal_date") }} className="space-y-2">
        <label htmlFor={`renewal-date-${cycle.id}`}>Contract signing / renewal date</label>
        <Input type="date" required id={`renewal-date-${cycle.id}`} aria-label={`Contract signing or renewal date for ${employeeName}`}
          disabled={busy || Boolean(cycle.pendingRenewalDate || cycle.newRenewalDate)} value={cycle.pendingRenewalDate || cycle.newRenewalDate || date} onChange={e => setDate(e.target.value)} />
        <p className="text-xs">This date becomes Last Renewal Date in Google Directory and the portal.</p>
        <Button size="sm" disabled={busy || !writeback || !(cycle.pendingRenewalDate || cycle.newRenewalDate || date)}>
          {busy ? "Updating records…" : cycle.pendingRenewalDate || cycle.newRenewalDate ? "Retry and complete renewal" : "Confirm signed contract"}
        </Button>
      </form> : <Button size="sm" variant="outline" disabled={busy || !writeback} onClick={() => setEditing(true)}>Contract signed / renewed</Button>}
    </>)}
    {error && <p role="alert">{error}</p>}
  </div>
}
