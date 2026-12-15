"use client"

import { useState } from "react"
import type { RenewalNotification } from "@/lib/contractRenewals"
import { Button } from "@/components/ui/button"

export function RenewalAlerts({ failures, followups, canManage, reload }: {
  failures: { notice: RenewalNotification; employee: string; retryable: boolean }[]
  followups: string[]
  canManage: boolean
  reload: () => Promise<void>
}) {
  const [busy, setBusy] = useState("")
  const [error, setError] = useState("")
  async function retry(id: string) {
    setBusy(id)
    setError("")
    try {
      const res = await fetch("/api/contract-renewals", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_delivery", notificationId: id }),
      })
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || "Could not retry this delivery.")
      if (result.notification?.status === "failed") setError("Delivery failed again. Check the People Team email configuration.")
      await reload()
    } catch (e) { setError(e instanceof Error ? e.message : "Could not retry this delivery.") }
    finally { setBusy("") }
  }
  if (!failures.length && !followups.length) return null
  return <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-950" aria-label="Renewal alerts">
    <h2 className="font-semibold">Renewals need attention</h2>
    {followups.map(text => <p className="text-sm" key={text}>{text}</p>)}
    {failures.map(({ notice, employee, retryable }) => <div key={notice.id} className="flex flex-wrap items-center justify-between gap-2">
      <div className="text-sm">
        <p className="font-medium">{employee} · {notice.stage.replaceAll("_", " ")} · Delivery failed</p>
        <p>{notice.attempts || 1} delivery attempt(s). {notice.nextRetryAt
          ? "Next automatic retry after " + new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" }).format(new Date(notice.nextRetryAt)) + " Cairo, Sunday–Thursday."
          : "Automatic attempts exhausted or manual review required."}</p>
        {!retryable && <p>This reminder is paused, decided, or superseded. Review its audit entry.</p>}
      </div>
      {retryable && canManage && <Button size="sm" variant="outline" disabled={Boolean(busy)} onClick={() => void retry(notice.id)}>{busy === notice.id ? "Retrying…" : "Retry delivery"}</Button>}
    </div>)}
    {error && <p role="alert" className="text-sm">{error}</p>}
  </section>
}
