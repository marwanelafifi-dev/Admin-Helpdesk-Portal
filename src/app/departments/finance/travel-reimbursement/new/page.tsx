"use client"

import { useRouter, useSearchParams } from "next/navigation"
import TravelReimbursementForm from "@/modules/finance/TravelReimbursementForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewTravelReimbursementRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "finance_travel_reimbursement")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Travel Reimbursement Request" : "New Travel Reimbursement Request"
  const subtitle = isEditing ? "Update the travel reimbursement request details" : "Submit a travel expense for reimbursement, with Authorized Manager approval"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="finance_travel_reimbursement" isEditing={isEditing} />

      <TravelReimbursementForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/departments/finance/travel-reimbursement")}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
