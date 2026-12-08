"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { canReceiveRenewalTest, renewalTestRecipient } from "@/lib/contractRenewalTest"

export function DeliveryTest({ disabled, choices, reload }: { disabled: boolean; choices: { id: string; label: string }[]; reload: () => Promise<void> }) {
  const { data: session } = useSession()
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState("")
  const [cycleId, setCycleId] = useState("")
  if (!canReceiveRenewalTest(session?.user?.email)) return null

  async function send() {
    setSending(true)
    setResult("")
    try {
      const response = await fetch("/api/contract-renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_delivery", cycleId }),
      })
      if (response.status === 400) {
        const body = await response.json()
        setResult(body.error || "Choose another employee with an active renewal.")
        return
      }
      if (!response.ok) throw new Error()
      const { results } = await response.json() as { results: { number: number; bellCreated: boolean; emailAccepted: boolean }[] }
      setResult(results.map(r => `Notice ${r.number} · ${r.bellCreated ? "Bell created" : "Bell failed"} · ${r.emailAccepted ? "Email accepted" : "Email failed"}`).join("\n"))
      await reload()
    } catch {
      setResult("Could not confirm delivery. Check your bell and inbox before retrying.")
    } finally {
      setSending(false)
    }
  }

  return <section className="rounded-lg border bg-card p-4">
    <h2 className="font-semibold">Personal delivery test</h2>
    <p className="my-2 text-sm text-muted-foreground">Send this employee’s three reminders only to {renewalTestRecipient}. Open Decisions to see your response and comment under Personal test.</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1 text-sm font-medium">Employee to test
        <select className="max-w-full rounded-md border bg-background p-2" disabled={sending || disabled} value={cycleId}
          onChange={e => { setCycleId(e.target.value); setResult("") }}>
          <option value="">Select an employee</option>
          {choices.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      </label>
      <Button variant="outline" onClick={send} disabled={sending || disabled || !choices.some(c => c.id === cycleId)}>{sending ? "Sending…" : "Send test to me"}</Button>
    </div>
    <p className="mt-2 whitespace-pre-line text-sm" role="status">{result}</p>
  </section>
}
