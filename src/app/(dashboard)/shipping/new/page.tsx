"use client"

import { useSearchParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import ShippingForm from "@/modules/shipping/ShippingForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewShippingRequestPage() {
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "shipping")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Shipping Request" : "New Shipping Request"
  const subtitle = isEditing ? "Update the shipping request details" : "Fill in the details below and submit for approval"

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/shipping"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Shipping
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="shipping" isEditing={isEditing} />

      <ShippingForm
        key={existingRequest?.id ?? "new"}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
