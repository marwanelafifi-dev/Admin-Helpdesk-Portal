"use client"

import { useRouter, useSearchParams } from "next/navigation"
import ReimbursementForm from "@/modules/finance/ReimbursementForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewReimbursementRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "finance_reimbursement")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit General Reimbursement Request" : "New General Reimbursement Request"
  const subtitle = isEditing ? "Update the reimbursement request details" : "Submit a general expense for reimbursement, with Direct Manager approval"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="finance_reimbursement" isEditing={isEditing} />

      <ReimbursementForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/departments/finance/reimbursement")}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
