"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { TravelForm } from "@/modules/travel/TravelForm"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewTravelRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "travel")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Travel Request" : "New Travel Request"
  const subtitle = isEditing ? "Update the travel request details" : "Submit a new travel request"

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="travel" isEditing={isEditing} />

      {/* Form */}
      <TravelForm key={existingRequest?.id ?? "new"} onCancel={() => router.push("/travel")} editingRequest={existingRequest} />
    </div>
  )
}
