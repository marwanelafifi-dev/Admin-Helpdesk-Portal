"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { renewalTestRecipient } from "@/lib/contractRenewalTest"

async function update(body: object) {
  const response = await fetch("/api/contract-renewals", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error((await response.json()).error || "Could not update the test employee.")
}

export function AddManualEmployee({ onAdded }: { onAdded: (id: string) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (!fields.lastRenewalDate) delete fields.lastRenewalDate
    setBusy(true)
    setError("")
    try {
      await update({ action: "add_manual_employee", employee: fields })
      setOpen(false)
      await onAdded(String(fields.employeeId).trim())
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save the test employee.") }
    finally { setBusy(false) }
  }
  return <Dialog open={open} onOpenChange={next => { if (!busy) { setOpen(next); setError("") } }}>
    <DialogTrigger asChild><Button variant="outline">Add test employee</Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto bg-background">
      <DialogTitle>Add test employee</DialogTitle>
      <DialogDescription>Use fictional employee details. You can send the three test reminders to {renewalTestRecipient} after saving.</DialogDescription>
      <form onSubmit={submit} className="grid gap-4 text-sm">
        <label className="grid gap-1">Employee ID<Input name="employeeId" required maxLength={64} /></label>
        <label className="grid gap-1">Employee name<Input name="fullName" required maxLength={160} /></label>
        <label className="grid gap-1">Department<Input name="department" required maxLength={160} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1">Start date<Input type="date" name="startDate" required /></label>
          <label className="grid gap-1">Last renewal (optional)<Input type="date" name="lastRenewalDate" /></label>
        </div>
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={busy}>Cancel</Button></DialogClose>
          <Button disabled={busy}>{busy ? "Adding…" : "Add employee"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function DeleteManualRecord({ cycleId, decisionId, name, reload }: { cycleId: string; decisionId?: string; name: string; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const label = decisionId ? "Delete test decision" : "Delete test employee"
  async function remove() {
    setBusy(true)
    try {
      await update({ action: decisionId ? "delete_manual_decision" : "delete_manual_employee", cycleId, decisionId })
      setOpen(false)
      await reload()
    } catch (e) { setError(e instanceof Error ? e.message : "Could not complete deletion.") }
    finally { setBusy(false) }
  }
  return <Dialog open={open} onOpenChange={next => { if (!busy) { setOpen(next); setError("") } }}>
    <DialogTrigger asChild><Button size="sm" variant="ghost" className="text-destructive">{label}</Button></DialogTrigger>
    <DialogContent className="bg-background"><DialogTitle>{label}?</DialogTitle>
      <DialogDescription>{decisionId ? `This clears the decision and signing or closure details for ${name} and returns the employee to Notifications.` : `This removes ${name} and their test decision from both tabs.`} Delivery history stays in the audit.</DialogDescription>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <DialogFooter><DialogClose asChild><Button variant="outline" disabled={busy}>Cancel</Button></DialogClose>
        <Button variant="destructive" disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : label}</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}
