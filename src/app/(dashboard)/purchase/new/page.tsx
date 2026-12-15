"use client"

import { useRouter, useSearchParams } from "next/navigation"
import PurchaseForm from "@/modules/purchase/PurchaseForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewPurchaseRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "purchase")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Purchase Request" : "New Purchase Request"
  const subtitle = isEditing ? "Update the purchase request details" : "Submit a purchase request for items from Amazon, Noon, or other suppliers"

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="purchase" isEditing={isEditing} />

      {/* Form */}
      <PurchaseForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/purchase")}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
