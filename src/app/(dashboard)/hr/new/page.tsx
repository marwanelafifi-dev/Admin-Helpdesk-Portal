"use client"

import { useSearchParams } from "next/navigation"
import { HRForm } from "@/modules/hr/HRForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewHRRequestPage() {
  const searchParams = useSearchParams()
  const type = searchParams.get("type") === "offboarding" ? "offboarding" : "onboarding"
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "hr")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit HR Request" : "New HR Request"
  const subtitle = isEditing ? "Update the HR request details" : "Submit an onboarding or offboarding request for the administration team"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="hr" isEditing={isEditing} />
      <HRForm
        key={existingRequest?.id ?? "new"}
        defaultType={type}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
