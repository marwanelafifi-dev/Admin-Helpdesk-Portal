"use client"

import { useState } from "react"
import type { RenewalCycle } from "@/lib/contractRenewals"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export function RenewalDecision({ cycle, employeeName, outcome, writeback, reload, personal = false, canManage = personal }: {
  cycle: RenewalCycle; employeeName: string; outcome?: string; writeback: boolean; reload: () => Promise<void>; personal?: boolean; canManage?: boolean
}) {
  const [date, setDate] = useState(cycle.pendingRenewalDate || cycle.newRenewalDate || "")
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [finalAction, setFinalAction] = useState("")
  const [closureDate, setClosureDate] = useState("")
  if (!cycle.decision) return null
  const approved = cycle.decision === "renew"
  async function save(action: "set_last_renewal_date" | "retry_outcome" | "close_rejected") {
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/contract-renewals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: personal ? action === "close_rejected" ? "close_test_rejected" : "complete_test_renewal" : action,
          cycleId: cycle.id, finalAction, date: action === "close_rejected" ? closureDate : cycle.pendingRenewalDate || cycle.newRenewalDate || date,
        }),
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
    {outcome === "failed" && canManage && <Button size="sm" variant="outline" disabled={busy} onClick={() => void save("retry_outcome")}>Retry HR email</Button>}
    {!approved && (cycle.closedAt ? <>
      <p className="font-semibold">{personal ? "Test rejection closed" : "Rejection closed"}</p>
      <p className="whitespace-pre-wrap break-words">{cycle.closureAction}</p>
      <p>Effective date · {cycle.closureDate}</p>
      <p className="text-xs">Recorded · {new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" }).format(new Date(cycle.closedAt))} · Cairo</p>
      <p className="break-words text-xs">{cycle.closedBy}</p>
    </> : !canManage ? <p>Awaiting HR follow-up</p> : editing ? <form className="space-y-2" onSubmit={e => { e.preventDefault(); void save("close_rejected") }}>
      <label htmlFor={`final-action-${cycle.id}`}>Final HR action</label>
      <textarea id={`final-action-${cycle.id}`} required maxLength={2000} value={finalAction} onChange={e => setFinalAction(e.target.value)} className="w-full rounded-md border bg-background p-2" />
      <label htmlFor={`closure-date-${cycle.id}`}>Effective date</label>
      <Input id={`closure-date-${cycle.id}`} type="date" required value={closureDate} onChange={e => setClosureDate(e.target.value)} />
      <Button size="sm" disabled={busy || !finalAction.trim() || !closureDate}>{busy ? "Saving…" : personal ? "Confirm test closure" : "Confirm rejection closure"}</Button>
    </form> : <Button variant="outline" size="sm" onClick={() => setEditing(true)}>{personal ? "Test rejection closure" : "Close rejected renewal"}</Button>)}
    {approved && (cycle.newRenewalDate && (personal || cycle.googleWritebackStatus === "completed") ? <>
      <p className="font-semibold text-teal-700 dark:text-teal-300">{personal ? "Test contract signed / renewed" : "Contract signed / renewed"}</p>
      <p>Renewal date · <time dateTime={cycle.newRenewalDate}>{cycle.newRenewalDate}</time></p>
      {cycle.closedAt && <p className="text-xs">Recorded · <time dateTime={cycle.closedAt}>{new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" }).format(new Date(cycle.closedAt))}</time> · Cairo</p>}
      <p className="break-words text-xs">{cycle.closedBy}</p>
      <p className="text-xs">{personal ? "Simulation saved to your personal test." : "Google Directory and portal updated."}</p>
    </> : <>
      <p className="text-sm">{personal ? "Try the contract signing step" : "Awaiting signed contract"}</p>
      {personal && <p className="text-xs">This simulates completion. Live signing updates Google Directory and the portal.</p>}
      {!personal && !writeback && <p className="text-xs">Google Directory write access must be enabled to complete this step.</p>}
      {cycle.googleWritebackError && <p className="text-xs text-red-700">{cycle.googleWritebackError}</p>}
      {canManage && ((editing || cycle.pendingRenewalDate || cycle.newRenewalDate) ? <form onSubmit={event => { event.preventDefault(); void save("set_last_renewal_date") }} className="space-y-2">
        <label htmlFor={`renewal-date-${cycle.id}`}>Contract signing / renewal date</label>
        <Input type="date" required id={`renewal-date-${cycle.id}`} aria-label={`Contract signing or renewal date for ${employeeName}`}
          disabled={busy || Boolean(cycle.pendingRenewalDate || cycle.newRenewalDate)} value={cycle.pendingRenewalDate || cycle.newRenewalDate || date} onChange={e => setDate(e.target.value)} />
        <p className="text-xs">{personal ? "The date and completion timestamp are saved to this test." : "This date becomes Last Renewal Date in Google Directory and the portal."}</p>
        <Button size="sm" disabled={busy || (!personal && !writeback) || !(cycle.pendingRenewalDate || cycle.newRenewalDate || date)}>
          {busy ? "Saving…" : personal ? "Confirm test signing" : cycle.pendingRenewalDate || cycle.newRenewalDate ? "Retry and complete renewal" : "Confirm signed contract"}
        </Button>
      </form> : <Button size="sm" variant="outline" disabled={busy || (!personal && !writeback)} onClick={() => setEditing(true)}>{personal ? "Test contract signed / renewed" : "Contract signed / renewed"}</Button>)}
    </>)}
    {error && <p role="alert">{error}</p>}
  </div>
}
