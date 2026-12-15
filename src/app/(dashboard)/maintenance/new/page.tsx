"use client"

import { useRouter, useSearchParams } from "next/navigation"
import MaintenanceForm from "@/modules/maintenance/MaintenanceForm"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewMaintenanceRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "maintenance")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Maintenance Request" : "New Maintenance Request"
  const subtitle = isEditing ? "Update the maintenance issue details" : "Submit a new maintenance issue for our facilities team"

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="maintenance" isEditing={isEditing} />

      {/* Form */}
      <MaintenanceForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/maintenance")}
        editingRequest={existingRequest}
        isEditing={isEditing}
      />
    </div>
  )
}
