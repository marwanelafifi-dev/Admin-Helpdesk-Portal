"use client"

import { useRouter, useSearchParams } from "next/navigation"
import InvoicePaymentForm from "@/modules/finance/InvoicePaymentForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewInvoicePaymentRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "finance_invoice_payment")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Pre Paid Invoice Request" : "New Pre Paid Invoice Request"
  const subtitle = isEditing ? "Update the pre paid invoice request details" : "Submit a pre paid vendor invoice"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="finance_invoice_payment" isEditing={isEditing} />

      <InvoicePaymentForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/departments/finance/invoices")}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
