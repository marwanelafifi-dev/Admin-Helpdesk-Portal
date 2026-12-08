"use client"

import { useEffect, useState } from "react"
import type { DecisionEmail, DecisionRecipient } from "@/lib/decisionEmailTypes"
import { Button } from "@/components/ui/button"

type Job = Pick<DecisionEmail, "id" | "action" | "recipients" | "lastAttemptAt" | "retryAt">
const labels = { pending: "Queued", sending: "Sending", accepted: "Accepted by mail server", temporary: "Retry pending",
  failed: "Email needs attention", unconfirmed: "Delivery unconfirmed", excluded: "Removed from delivery" }

export function DecisionEmailStatus({ requestId }: { requestId: string }) {
  const url = "/api/requests/" + encodeURIComponent(requestId) + "/outcome-email"
  const [jobs, setJobs] = useState<Job[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const res = await fetch(url, { cache: "no-store", signal: controller.signal })
        if (res.status === 403) { setJobs([]); return }
        if (!res.ok) throw new Error()
        const body = await res.json()
        if (!controller.signal.aborted) { setJobs(body.jobs); setError("") }
      } catch { if (!controller.signal.aborted) setError("Could not load outcome email status.") }
    }
    void refresh()
    const timer = setInterval(refresh, 60000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [url])

  async function retry(job: Job, recipient: DecisionRecipient) {
    const uncertain = recipient.status === "unconfirmed"
    if (uncertain && !window.confirm("The mail server may already have accepted this email. Send another copy to " + recipient.email + "?")) return
    setBusy(true)
    setError("")
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: job.id, email: recipient.email, attempts: recipient.attempts, confirmUnconfirmed: uncertain }) })
      if (!res.ok && res.status !== 409) throw new Error()
      setJobs((await res.json()).jobs)
    } catch { setError("Could not confirm the retry. Refresh the request to check delivery.") }
    finally { setBusy(false) }
  }

  return <>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {jobs.map(job => {
      const accepted = job.recipients.filter(r => r.status === "accepted").length
      const attention = job.recipients.some(r => r.status === "failed" || r.status === "unconfirmed")
      return <section key={job.id} className="space-y-2 border-t pt-4" aria-label="Decision email delivery">
        <h3 className="text-sm font-semibold">{attention ? "Email needs attention" : "Outcome email"} · {job.action === "approved" ? "Approved" : "Rejected"}</h3>
        <p className="text-xs text-muted-foreground">{accepted} of {job.recipients.length} recipients accepted by the mail server{job.retryAt && " · Next retry " + new Date(job.retryAt).toLocaleString()}</p>
        <details open={attention || undefined}><summary className="cursor-pointer text-sm">Recipient details</summary>
          <ul className="divide-y">{job.recipients.map(r => <li key={r.email} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <span className="break-all">{r.field.toUpperCase()} · {r.email}</span><span>{labels[r.status]}</span>
            {r.detail && <span className="text-xs text-muted-foreground">{r.detail}</span>}
            {["failed", "unconfirmed", "temporary"].includes(r.status) && <Button type="button" variant="outline" size="sm" disabled={busy}
              aria-label={"Retry email to " + r.email} onClick={() => retry(job, r)}>Retry email</Button>}
          </li>)}</ul>
        </details>
      </section>
    })}
  </>
}
