"use client"
import { useDuplicateRequest } from "@/hooks/useDuplicateRequest"

import { FileDropArea } from "@/components/ui/FileDropArea"
import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useForm, Controller, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { EventPayloadSchema, FLOOR_NUMBERS } from "./event.schema"
import { submitRequest, updateRequest, pushToServer, type EngineRequest } from "@/services/engineService"
import { filesToAttachments } from "@/lib/attachments"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { MarkdownEditor } from "@/components/ui/MarkdownEditor"
import { AlertCircle, Calendar, Upload, X, MapPin, Building2, FileText } from "lucide-react"
import { cn } from "@/lib/utils"
import { CcEmailsField } from "@/components/ui/CcEmailsField"
import { SearchableSelect } from "@/components/ui/SearchableSelect"
import { getList } from "@/lib/companyDataStore"

const BRAND = "#ea580c" // orange-600


type EventForm = z.infer<typeof EventPayloadSchema>

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="flex items-center gap-1 text-xs text-red-500 mt-1">
      <AlertCircle className="h-3 w-3 flex-shrink-0" />
      {message}
    </p>
  )
}

function SectionHeader({ icon: Icon, title, subtitle }: { icon: React.ElementType; title: string; subtitle?: string }) {
  return (
    <CardHeader className="pb-4">
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: `${BRAND}18` }}>
          <Icon className="h-5 w-5" style={{ color: BRAND }} />
        </div>
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
      </div>
    </CardHeader>
  )
}

export function EventForm({ onCancel, editingRequest, isEditing }: { onCancel?: () => void; editingRequest?: EngineRequest | null; isEditing?: boolean }) {
  const router = useRouter()
  const { data: session } = useSession()
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([])
  const [departments, setDepartments] = useState<string[]>([])
  useEffect(() => { setDepartments(getList("departments")) }, [])

  const { register, control, handleSubmit, formState: { errors, isSubmitting }, reset, setValue } = useForm<EventForm>({
    resolver: zodResolver(EventPayloadSchema) as any,
    defaultValues: { attachments: [], ccEmails: [] },
  })
  const duplicateTitle = useDuplicateRequest("event", reset)?.title

  const eventLocationType = useWatch({ control, name: "eventLocationType" })

  useEffect(() => {
    if (isEditing && editingRequest?.payload) {
      const payload = editingRequest.payload as any
      reset({
        requestTitle: editingRequest.title || "",
        description: payload.description || "",
        eventLocationType: payload.eventLocationType || undefined,
        floorNumber: payload.floorNumber || "",
        roomArea: payload.roomArea || "",
        addressOrUrl: payload.addressOrUrl || "",
        eventDate: payload.eventDate || "",
        eventTime: payload.eventTime || "",
        expectedAttendees: payload.expectedAttendees || 1,
        department: payload.department || "",
        notes: payload.notes || "",
        ccEmails: payload.ccEmails || [],
      })
    }
  }, [editingRequest, isEditing, reset])

  const handleCancel = onCancel ?? (() => router.push("/event"))

  const onSubmit = async (data: EventForm) => {
    if (duplicateTitle && data.requestTitle.trim().toLowerCase() === duplicateTitle.trim().toLowerCase()) {
      window.alert("Please enter a different request title.")
      return
    }
    let redirectTo: string | null = null
    try {
      if (isEditing && editingRequest) {
        updateRequest(editingRequest.id, data, {
          title: data.requestTitle,
          requesterId: editingRequest.requesterId,
          requesterName: editingRequest.requesterName,
          requesterEmail: editingRequest.requesterEmail,
        })
      } else {
        // 1. Create new request first
        const newReq = await submitRequest("event", { ...data, attachments: [] } as any, {
          title: data.requestTitle,
          requesterId: session?.user?.id || "USR-001",
          requesterName: session?.user?.name || session?.user?.email || "Current User",
          requesterEmail: session?.user?.email || "user@si-ware.com",
        })

        // 2. Upload files if any
        if (uploadedFiles.length > 0) {
          const attachments = await filesToAttachments(uploadedFiles, newReq.id)
          if (attachments.length > 0) {
            const updated = updateRequest(newReq.id, { ...data, attachments } as any, { title: data.requestTitle })
            if (updated) {
              void pushToServer(updated)
            }
          }
        }

      }
      redirectTo = "/event"
    } catch (error) {
      console.error(isEditing ? "Failed to update request:" : "Failed to create request:", error)
    }
    if (redirectTo) {
      router.push(redirectTo)
      router.refresh()
    }
  }

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

        {/* Card 1 — Request Details */}
        <Card>
          <SectionHeader icon={Calendar} title="Request Details" subtitle="Basic information about your event request" />
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="requestTitle">Request Title <span className="text-red-500">*</span></Label>
              <Input
                id="requestTitle"
                placeholder="e.g. Q2 Team Building Event"
                {...register("requestTitle")}
                className={cn(errors.requestTitle && "border-red-400")}
              />
              <FieldError message={errors.requestTitle?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Controller name="description" control={control} render={({ field }) => (
                <MarkdownEditor id="description" value={field.value ?? ""} onChange={field.onChange} placeholder="Provide details about your request..." rows={4} />
              )} />
            </div>
          </CardContent>
        </Card>

        {/* Card 2 — Event Type */}
        <Card>
          <SectionHeader icon={Building2} title="Event Type" subtitle="Select whether this is an internal or external event" />
          <CardContent className="space-y-4">
            {/* Mutually-exclusive checkbox pair */}
            <div className="space-y-2">
              {(["internal", "external"] as const).map((type) => {
                const checked = eventLocationType === type
                const label = type === "internal" ? "Internal Event" : "External Event"
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setValue("eventLocationType", type, { shouldValidate: true })}
                    className={cn(
                      "w-full flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left transition-all",
                      checked
                        ? "border-orange-500 bg-orange-50"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    )}
                  >
                    <span
                      className={cn(
                        "h-5 w-5 rounded flex items-center justify-center border-2 flex-shrink-0 transition-colors",
                        checked ? "border-orange-500 bg-orange-500" : "border-gray-300 bg-white"
                      )}
                    >
                      {checked && (
                        <svg className="h-3 w-3 text-white" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    <span className={cn("text-sm font-medium", checked ? "text-orange-700" : "text-gray-700")}>
                      {label}
                    </span>
                  </button>
                )
              })}
              <FieldError message={errors.eventLocationType?.message} />
            </div>

            {/* Internal Event — Floor + Room/Area */}
            {eventLocationType === "internal" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="floorNumber">Floor Number <span className="text-red-500">*</span></Label>
                  <Controller
                    name="floorNumber"
                    control={control}
                    render={({ field }) => (
                      <select
                        {...field}
                        id="floorNumber"
                        className={cn(
                          "w-full h-10 rounded-md border bg-background px-3 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                          errors.floorNumber ? "border-red-400" : "border-input"
                        )}
                      >
                        <option value="">Select floor</option>
                        {FLOOR_NUMBERS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    )}
                  />
                  <FieldError message={errors.floorNumber?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="roomArea">Room/Area <span className="text-red-500">*</span></Label>
                  <Input
                    id="roomArea"
                    placeholder="e.g. Conference Room A"
                    {...register("roomArea")}
                    className={cn(errors.roomArea && "border-red-400")}
                  />
                  <FieldError message={errors.roomArea?.message} />
                </div>
              </div>
            )}

            {/* External Event — Address / Location URL */}
            {eventLocationType === "external" && (
              <div className="space-y-1.5 pt-2">
                <Label htmlFor="addressOrUrl">Address / Location URL <span className="text-red-500">*</span></Label>
                <Input
                  id="addressOrUrl"
                  placeholder="Enter venue address or paste a location URL"
                  {...register("addressOrUrl")}
                  className={cn(errors.addressOrUrl && "border-red-400")}
                />
                <FieldError message={errors.addressOrUrl?.message} />
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card 3 — Event Details */}
        <Card>
          <SectionHeader icon={MapPin} title="Event Details" subtitle="Date, attendees, and department" />
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="eventDate">Event Date <span className="text-red-500">*</span></Label>
                <Input
                  id="eventDate"
                  type="date"
                  {...register("eventDate")}
                  className={cn(errors.eventDate && "border-red-400")}
                />
                <FieldError message={errors.eventDate?.message} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eventTime">Event Time</Label>
                <Input id="eventTime" type="time" {...register("eventTime")} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="expectedAttendees">Expected Attendees <span className="text-red-500">*</span></Label>
                <Input
                  id="expectedAttendees"
                  type="number"
                  min="1"
                  placeholder="e.g. 50"
                  {...register("expectedAttendees", { valueAsNumber: true })}
                  className={cn(errors.expectedAttendees && "border-red-400")}
                />
                <FieldError message={errors.expectedAttendees?.message} />
              </div>
              <div className="space-y-1.5">
                <Label>Department <span className="text-red-500">*</span></Label>
                <Controller
                  name="department"
                  control={control}
                  render={({ field }) => (
                    <SearchableSelect
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={departments}
                      placeholder="Select department"
                      hasError={!!errors.department}
                    />
                  )}
                />
                <FieldError message={errors.department?.message} />
              </div>
            </div>

          </CardContent>
        </Card>

        {/* Card 4 — Attachments */}
        <Card>
          <SectionHeader icon={Upload} title="Attachments" subtitle="Upload agenda, venue details, or quotes" />
          <CardContent>
            <FileDropArea className="space-y-3">
              <input
                id="attachments"
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.currentTarget.files ?? [])
                  setUploadedFiles(current => [...current, ...files])
                  e.currentTarget.value = ""
                }}
              />
              <button
                type="button"
                onClick={() => document.getElementById("attachments")?.click()}
                className={`w-full px-6 py-8 border-2 border-dashed rounded-lg transition-all duration-200 flex flex-col items-center justify-center gap-2 ${uploadedFiles.length > 0 ? "border-orange-400 bg-orange-50/60 hover:bg-orange-50" : "border-orange-300 hover:border-orange-500 hover:bg-orange-50"}`}
              >
                {uploadedFiles.length > 0 ? (
                  <>
                    <FileText className="h-5 w-5 text-orange-600" />
                    <span className="text-sm font-semibold text-orange-700">
                      {uploadedFiles.length === 1 ? uploadedFiles[0].name : `${uploadedFiles.length} files selected`}
                    </span>
                    <span className="text-xs text-orange-500">Drop more files or browse</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-6 w-6 text-orange-600" />
                    <span className="text-sm font-medium text-gray-700">Drop files here or browse</span>
                    <span className="text-xs text-muted-foreground">Agenda, venue details, or supporting documents</span>
                  </>
                )}
              </button>

              {uploadedFiles.length > 0 && (
                <div className="space-y-1.5">
                  {uploadedFiles.map((file, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-orange-50 border border-orange-200">
                      <span className="text-sm text-gray-700 truncate">{file.name}</span>
                      <span className="text-xs text-gray-400 flex-shrink-0">{(file.size / 1024).toFixed(0)} KB</span>
                      <button
                        type="button"
                        onClick={() => setUploadedFiles(uploadedFiles.filter((_, i) => i !== idx))}
                        className="p-1 hover:bg-orange-200 rounded transition-colors flex-shrink-0"
                      >
                        <X className="h-4 w-4 text-orange-600" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">Optional: Upload supporting documents for faster approval</p>
            </FileDropArea>
          </CardContent>
        </Card>

        {/* Card 5 — CC Notifications */}
        <Card>
          <SectionHeader icon={Calendar} title="CC Notifications" subtitle="Additional recipients for email updates on this request" />
          <CardContent>
            <Controller
              control={control}
              name="ccEmails"
              render={({ field }) => (
                <CcEmailsField value={field.value ?? []} onChange={field.onChange} />
              )}
            />
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="form-footer border-t bg-gray-50 py-4 px-1 flex items-center justify-end gap-3">
          <Button type="button" variant="ghost" onClick={handleCancel}>Cancel</Button>
          <Button
            type="submit"
            disabled={isSubmitting}
            style={{ backgroundColor: BRAND }}
            className="text-white hover:opacity-90 min-w-[160px]"
          >
            {isSubmitting ? "Submitting…" : "Submit Request"}
          </Button>
        </div>
      </form>
    </div>
  )
}

export default EventForm
