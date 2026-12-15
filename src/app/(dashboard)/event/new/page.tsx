"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useAuthorizedRequestEdit } from "@/hooks/useAuthorizedRequestEdit"
import { RequestEditNotice } from "@/components/request/RequestEditNotice"
import { EventForm } from "@/modules/event/EventForm"
import { FirstRequestGuide } from "@/components/help/FirstRequestGuide"

export default function NewEventRequestPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const requestId = searchParams.get("id")
  const edit = useAuthorizedRequestEdit(requestId, "event")
  if (edit.status === "loading") return <RequestEditNotice />
  if (edit.status === "error") return <RequestEditNotice message={edit.message} />
  const existingRequest = edit.request
  const isEditing = edit.status === "ready"
  const title = isEditing ? "Edit Event Request" : "New Event Request"
  const subtitle = isEditing ? "Update the event request details" : "Submit a new event request"

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm mt-0.5">{subtitle}</p>
      </div>
      <FirstRequestGuide moduleId="event" isEditing={isEditing} />
      <EventForm
        key={existingRequest?.id ?? "new"}
        onCancel={() => router.push("/event")}
        isEditing={isEditing}
        editingRequest={existingRequest}
      />
    </div>
  )
}
