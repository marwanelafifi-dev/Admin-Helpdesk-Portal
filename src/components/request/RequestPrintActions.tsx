"use client"

import { useState, type RefObject } from "react"
import { Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { canPrintFinanceSignatures, preloadPrintPdf, printRequestAttachments, type PrintAttachment } from "@/lib/financeRequestPrint"
import { buildRequestPrintHtml, type PrintableRequest } from "@/lib/requestPrint"
import type { HrTravelLetter } from "@/modules/hr/hrTravelLetter.schema"

export function RequestPrintActions({ request, attachments, statusLabel, role, descriptionRef }: {
  request: PrintableRequest
  attachments: PrintAttachment[]
  statusLabel: string
  role?: string | null
  descriptionRef?: RefObject<HTMLDivElement | null>
}) {
  const [preparing, setPreparing] = useState(false)
  const [includeSignatures, setIncludeSignatures] = useState(true)
  const [error, setError] = useState("")
  const canPrintSignatures = canPrintFinanceSignatures(request.module, role)
  const files = [...attachments]

  if (request.module === "hr_travel_letter") {
    const letter = request.payload as HrTravelLetter
    files.unshift(...(letter.visaDocumentAttachment ?? []).filter(file => file != null))
    if (letter.passportAttachment) files.unshift({ ...letter.passportAttachment, linkedLetterDocument: "passport" })
    if (letter.invitationLetterAttachment) files.unshift({ ...letter.invitationLetterAttachment, linkedLetterDocument: "invitation" })
  }

  const print = async (includeAttachments: boolean) => {
    const descriptionHtml = descriptionRef?.current?.innerHTML
    const printWindow = window.open("", "_blank")
    if (!printWindow) {
      setError("Allow pop-ups for the portal to print this request.")
      return
    }
    printWindow.opener = null
    setError("")
    setPreparing(true)
    try {
      printWindow.document.body.textContent = "Preparing request for printing…"
      const attachmentHtml = await printRequestAttachments(files, request.id, includeAttachments, (completed, total) => {
        if (!printWindow.closed) printWindow.document.body.textContent = `Preparing attachments (${completed} of ${total})…`
      })
      if (printWindow.closed) return

      const html = buildRequestPrintHtml(request, {
        statusLabel,
        origin: window.location.origin,
        includeSignatures: canPrintSignatures && includeSignatures,
        includeAttachments,
        attachmentHtml,
        descriptionHtml,
      })
      printWindow.document.open()
      printWindow.document.write(html)
      printWindow.document.close()

      await Promise.all(Array.from(printWindow.document.images, image => image.decode().catch(() => {
        const fallback = image.nextElementSibling
        if (!fallback?.classList.contains("attachment-preview-fallback")) return
        fallback.removeAttribute("hidden")
        image.remove()
      })))
      if (!printWindow.closed) printWindow.print()
    } catch {
      printWindow.close()
      setError("Could not prepare this printout. Please try again.")
    } finally {
      setPreparing(false)
    }
  }

  return <>
    {canPrintSignatures && (
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={includeSignatures} onChange={event => setIncludeSignatures(event.target.checked)} />
        Include signature lines
      </label>
    )}
    <Button variant="outline" onClick={() => void print(false)} disabled={preparing} title="Print request summary" className="gap-2">
      <Printer className="h-4 w-4" />
      {preparing ? "Preparing print…" : "Print"}
    </Button>
    {files.length > 0 && (
      <Button
        variant="outline"
        disabled={preparing}
        onPointerEnter={() => preloadPrintPdf(files)}
        onFocus={() => preloadPrintPdf(files)}
        onClick={() => void print(true)}
        className="gap-2"
      >
        <Printer className="h-4 w-4" /> Print with Attachments
      </Button>
    )}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </>
}
