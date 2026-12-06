"use client"

import { useState } from "react"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { canReceiveRenewalTest, renewalTestRecipient } from "@/lib/contractRenewalTest"

export function DeliveryTest({ disabled }: { disabled: boolean }) {
  const { data: session } = useSession()
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState("")
  if (!canReceiveRenewalTest(session?.user?.email)) return null

  async function send() {
    setSending(true)
    setResult("")
    try {
      const response = await fetch("/api/contract-renewals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test_delivery" }),
      })
      if (!response.ok) throw new Error()
      const { results } = await response.json() as { results: { number: number; bellCreated: boolean; emailAccepted: boolean }[] }
      setResult(results.map(r => `Notice ${r.number} · ${r.bellCreated ? "Bell created" : "Bell failed"} · ${r.emailAccepted ? "Email accepted" : "Email failed"}`).join("\n"))
    } catch {
      setResult("Could not confirm delivery. Check your bell and inbox before retrying.")
    } finally {
      setSending(false)
    }
  }

  return <section className="rounded-lg border bg-card p-4">
    <h2 className="font-semibold">Personal delivery test</h2>
    <p className="my-2 text-sm text-muted-foreground">Send all three manager reminders now to {renewalTestRecipient}. Each includes an email and a bell alert. The decision buttons use a fictional employee.</p>
    <Button variant="outline" onClick={send} disabled={sending || disabled}>{sending ? "Sending…" : "Send test to me"}</Button>
    <p className="mt-2 whitespace-pre-line text-sm" role="status">{result}</p>
  </section>
}
