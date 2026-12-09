"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"

export function DeliveryTest({ cycleId, reload }: { cycleId: string; reload: () => Promise<void> }) {
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState("")
  async function send() {
    setSending(true)
    setResult("")
    try {
      const response = await fetch("/api/contract-renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_delivery", cycleId }),
      })
      if (!response.ok) {
        const body = await response.json()
        setResult(body.error || "Could not send the test reminders.")
        return
      }
      const { results } = await response.json() as { results: { number: number; bellCreated: boolean; emailAccepted: boolean }[] }
      setResult(results.map(r => `Notice ${r.number} · ${r.bellCreated ? "Bell created" : "Bell failed"} · ${r.emailAccepted ? "Email accepted" : "Email failed"}`).join("\n"))
      await reload()
    } catch {
      setResult("Could not confirm delivery. Check your bell and inbox before retrying.")
    } finally {
      setSending(false)
    }
  }

  return <div>
    <Button size="sm" variant="outline" onClick={send} disabled={sending}>{sending ? "Sending…" : "Send test to me"}</Button>
    {result && <p className="mt-1 whitespace-pre-line text-xs" role="status">{result}</p>}
  </div>
}
