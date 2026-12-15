"use client"
import { useDuplicateRequest } from "@/hooks/useDuplicateRequest"

import { FileDropArea } from "@/components/ui/FileDropArea"
import { useState, useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { useForm, Controller } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { TravelFormSchema, VisaApplicationFormSchema, HotelFlightReservationFormSchema, type TravelFormInput, type TravelForm as TravelFormType, CURRENCIES, PAYMENT_METHODS, TRIP_SERVICES } from "./travel.schema"
import { pushToServer, submitRequestWithDocuments, updateRequest, type DocumentSubmissionAttempt, type EngineRequest } from "@/services/engineService"
import { filesToAttachments, uploadAttachment } from "@/lib/attachments"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { AlertCircle, Plane, DollarSign, Upload, X, CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { CcEmailsField } from "@/components/ui/CcEmailsField"
import { SearchableSelect } from "@/components/ui/SearchableSelect"
import { getList, getAuthorizedManagers } from "@/lib/companyDataStore"

const BRAND = "#14b8a6" // teal-500

type FormData = TravelFormType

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
    <CardHeader className="pb-4 border-b">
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

function AttachmentUploadZone({ label, required = false, onChange, value, storedName }: { label: string; required?: boolean; onChange: (file: File | null) => void; value?: File; storedName?: string }) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium">
        {label} {required && <span className="text-red-500">*</span>}
      </Label>
      <FileDropArea className="relative">
        <input
          type="file"
          className="hidden"
          id={`upload-${label}`}
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => document.getElementById(`upload-${label}`)?.click()}
          className="w-full px-4 py-6 border-2 border-dashed rounded-lg hover:bg-opacity-40 transition-all flex flex-col items-center justify-center gap-1.5 group"
          style={{
            borderColor: BRAND,
            backgroundColor: `${BRAND}08`,
          }}
        >
          <Upload className="h-5 w-5 group-hover:scale-110 transition-transform" style={{ color: BRAND }} />
          <span className="text-sm font-medium text-gray-700">
            {value?.name || storedName || "Drop a file here or browse"}
          </span>
          <span className="text-xs text-muted-foreground">
            {value ? `${(value.size / 1024 / 1024).toFixed(2)} MB` : storedName ? "Drop a file or browse to replace it" : "Select a file"}
          </span>
        </button>
      </FileDropArea>
    </div>
  )
}

export function TravelForm({ onCancel, editingRequest }: { onCancel?: () => void; editingRequest?: EngineRequest | null }) {
  const router = useRouter()
  const { data: session } = useSession()
  const storedPayload = editingRequest?.payload
  const storedFormSchema = storedPayload?.travelType === "hotel_flight_reservation" ? HotelFlightReservationFormSchema : VisaApplicationFormSchema
  const storedFormValues = Object.fromEntries(Object.entries(storedPayload ?? {}).filter(([key]) => Object.hasOwn(storedFormSchema.shape, key)))
  const storedAttachmentName = (key: string) => {
    const attachment = storedPayload?.[key]
    return attachment && typeof attachment === "object" && "name" in attachment && typeof attachment.name === "string"
      ? attachment.name : undefined
  }
  const [authorizedManagers, setAuthorizedManagers] = useState<Array<{ name: string; email: string }>>([])
  const [divisions, setDivisions] = useState<string[]>([])
  const [costCenters, setCostCenters] = useState<string[]>([])
  const [attachmentError, setAttachmentError] = useState<string>("")
  const submission = useRef<DocumentSubmissionAttempt>({})

  // File states
  const [amanStickerFile, setAmanStickerFile] = useState<File | null>(null)
  const [passportFile, setPassportFile] = useState<File | null>(null)
  const [hotelPhotoFile, setHotelPhotoFile] = useState<File | null>(null)
  const [flightPhotoFile, setFlightPhotoFile] = useState<File | null>(null)
  const [invitationLetterFile, setInvitationLetterFile] = useState<File | null>(null)
  const [additionalFiles, setAdditionalFiles] = useState<File[]>([])
  const [peopleTeamAvailable, setPeopleTeamAvailable] = useState(true)
  const [peopleTeamMessage, setPeopleTeamMessage] = useState("People Team will be available soon.")

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
    setValue,
    reset,
  } = useForm<TravelFormInput, unknown, FormData>({
    resolver: zodResolver(TravelFormSchema),
    defaultValues: {
      travelType: "visa_application",
      authorizedManager: "",
      costCenter: "",
      division: "",
      purposeOfTrip: "",
      destination: "",
      dateFrom: "",
      dateTo: "",
      tripServices: ["Hotel", "Flight"],
      hotelNameOrLink: "",
      flightNameOrLink: "",
      tripAllowance: 0,
      airTicket: 0,
      hotel: 0,
      transportationCarRental: 0,
      others: "",
      othersAmount: 0,
      currency: "USD",
      estimatedTotalCosts: 0,
      paymentMethod: "cash",
      paymentAmount: 0,
      cashAmount: 0,
      creditCardAmount: 0,
      paymentCurrency: "USD",
      ccEmails: [],
      notes: "",
      ...storedFormValues,
      requestTitle: editingRequest?.title ?? "",
    },
  })
  const duplicateTitle = useDuplicateRequest(editingRequest ? "" : "travel", reset)?.title
  const travelType = watch("travelType")

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        const people = data?.settings?.supportFunctionAvailability?.people
        if (!people) return
        const enabled = people.enabled !== false
        setPeopleTeamAvailable(enabled)
        setPeopleTeamMessage(people.unavailableMessage || "People Team will be available soon.")
        if (!enabled && !editingRequest) {
          setValue("needsHrLetter", false)
          setInvitationLetterFile(null)
        }
      })
      .catch(() => {})
  }, [setValue, editingRequest])

  // Load company data (client-only to avoid hydration mismatch)
  useEffect(() => {
    if (typeof window !== "undefined") {
      setAuthorizedManagers(getAuthorizedManagers())
      setDivisions(getList("sectors")) // Divisions use sectors from company data
      setCostCenters(getList("cost_centers"))
    }
  }, [])

  const tripServices = watch("tripServices") || []
  const hotelSelected = tripServices.includes("Hotel")
  const flightSelected = tripServices.includes("Flight")

  // Watch cost fields and auto-calculate total
  const tripAllowance = Number(watch("tripAllowance")) || 0
  const airTicket = Number(watch("airTicket")) || 0
  const hotel = Number(watch("hotel")) || 0
  const transportationCarRental = Number(watch("transportationCarRental")) || 0
  const othersAmount = Number(watch("othersAmount")) || 0
  const othersText = watch("others") || ""
  const paymentMethod = watch("paymentMethod")
  const needsHrLetter = watch("needsHrLetter")

  useEffect(() => {
    // Only include othersAmount if Others text is filled
    const othersValue = othersText.trim() ? othersAmount : 0
    const total = tripAllowance + airTicket + hotel + transportationCarRental + othersValue
    setValue("estimatedTotalCosts", total)
  }, [tripAllowance, airTicket, hotel, transportationCarRental, othersAmount, othersText, setValue])

  // These uploads are local files rather than registered form values. Validate
  // them during both successful and failed React Hook Form submissions.
  const validateRequiredAttachments = () => {
    if (travelType === "visa_application" && !amanStickerFile && !storedAttachmentName("amanSticker")) {
      setAttachmentError("Aman Sticker is required")
      return false
    }
    if (!passportFile && !storedAttachmentName("passport")) {
      setAttachmentError("Passport is required")
      return false
    }
    if (needsHrLetter && !invitationLetterFile && !storedAttachmentName("invitationLetter")) {
      setAttachmentError("Invitation Letter is required when requesting an HR Letter")
      return false
    }
    setAttachmentError("")
    return true
  }

  const onSubmit = async (data: FormData) => {
    if (duplicateTitle && data.requestTitle.trim().toLowerCase() === duplicateTitle.trim().toLowerCase()) {
      window.alert("Please enter a different request title.")
      return
    }
    if (!validateRequiredAttachments()) return

    try {
      const buildPayload = async (id: string) => {
        const uploadDocument = (field: string, file: File | null) =>
          file ? uploadAttachment(id, file) : Promise.resolve(storedPayload?.[field] ?? null)
        const [amanSticker, passport, hotelPhoto, flightPhoto, invitationLetter, newAttachments] = await Promise.all([
          data.travelType === "visa_application" ? uploadDocument("amanSticker", amanStickerFile) : Promise.resolve(null),
          uploadDocument("passport", passportFile),
          uploadDocument("hotelPhoto", hotelPhotoFile),
          uploadDocument("flightPhoto", flightPhotoFile),
          data.needsHrLetter ? uploadDocument("invitationLetter", invitationLetterFile) : Promise.resolve(null),
          filesToAttachments(additionalFiles, id),
        ])
        const storedAttachments = Array.isArray(storedPayload?.additionalAttachments) ? storedPayload.additionalAttachments : []
        return {
          ...storedPayload, ...data, amanSticker, passport, hotelPhoto, flightPhoto, invitationLetter,
          additionalAttachments: [...storedAttachments, ...newAttachments],
        }
      }
      if (editingRequest) {
        const payload = await buildPayload(editingRequest.id)
        const updated = updateRequest(editingRequest.id, payload, { title: data.requestTitle }, false)
        if (!updated || !await pushToServer(updated)) throw new Error("Could not save the travel request changes.")
      } else {
        await submitRequestWithDocuments("travel", {
          title: data.requestTitle,
          requesterId: session?.user?.id || "USR-001",
          requesterName: session?.user?.name || session?.user?.email || "Current User",
          requesterEmail: session?.user?.email || "",
        }, submission.current, buildPayload)
      }
      router.push("/travel")
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : "Failed to submit request. Please try again.")
      console.error(err)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, validateRequiredAttachments)} className="max-w-4xl mx-auto space-y-6 pb-6">
      {/* Travel Type Selector */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Travel Request Type</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => setValue("travelType", "visa_application")}
              className={cn(
                "flex-1 px-4 py-3 rounded-lg border-2 font-medium transition-all",
                travelType === "visa_application"
                  ? "border-teal-500 bg-teal-50 text-teal-900"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              )}
            >
              Visa Application
            </button>
            <button
              type="button"
              onClick={() => setValue("travelType", "hotel_flight_reservation")}
              className={cn(
                "flex-1 px-4 py-3 rounded-lg border-2 font-medium transition-all",
                travelType === "hotel_flight_reservation"
                  ? "border-teal-500 bg-teal-50 text-teal-900"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
              )}
            >
              Hotel & Flight Reservation
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Basic Information */}
      <Card>
        <SectionHeader icon={Plane} title="Basic Information" />
        <CardContent className="space-y-4 pt-6">
          <div>
            <Label className="text-sm font-medium">Request Title *</Label>
            <Controller
              name="requestTitle"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  placeholder="e.g., Conference in Cairo"
                  className="mt-2"
                />
              )}
            />
            <FieldError message={errors.requestTitle?.message} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium">Authorized Manager *</Label>
              <Controller
                name="authorizedManager"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={(authorizedManagers || []).map((m) => m.name)}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select Authorized Manager"
                  />
                )}
              />
              <FieldError message={errors.authorizedManager?.message} />
            </div>

            <div>
              <Label className="text-sm font-medium">Cost Center *</Label>
              <Controller
                name="costCenter"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={costCenters || []}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select Cost Center"
                  />
                )}
              />
              <FieldError message={errors.costCenter?.message} />
            </div>
          </div>

          {travelType === "hotel_flight_reservation" && (
            <div>
              <Label className="text-sm font-medium">Division *</Label>
              <Controller
                name="division"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    options={divisions || []}
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select Division"
                  />
                )}
              />
              <FieldError message={errors.division?.message} />
            </div>
          )}

          {travelType === "visa_application" && (
            <>
              <div>
                <Label className="text-sm font-medium">Division *</Label>
                <Controller
                  name="division"
                  control={control}
                  render={({ field }) => (
                    <SearchableSelect
                      options={divisions || []}
                      value={field.value}
                      onChange={field.onChange}
                      placeholder="Select Division"
                    />
                  )}
                />
                <FieldError message={errors.division?.message} />
              </div>

              <div>
                <Label className="text-sm font-medium">Description *</Label>
                <Controller
                  name="purposeOfTrip"
                  control={control}
                  render={({ field }) => (
                    <Textarea
                      {...field}
                      placeholder="Describe the purpose of this visa application"
                      className="mt-2"
                      rows={3}
                      maxLength={500}
                    />
                  )}
                />
                <FieldError message={errors.purposeOfTrip?.message} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Trip Details */}
      <Card>
        <SectionHeader icon={Plane} title="Trip Details" />
        <CardContent className="space-y-4 pt-6">
          {travelType === "hotel_flight_reservation" && (
            <>
              <div>
                <Label className="text-sm font-medium">Purpose of Trip *</Label>
                <Controller
                  name="purposeOfTrip"
                  control={control}
                  render={({ field }) => (
                    <Textarea
                      {...field}
                      placeholder="Describe the purpose of this trip"
                      className="mt-2"
                      rows={3}
                      maxLength={500}
                    />
                  )}
                />
                <FieldError message={errors.purposeOfTrip?.message} />
              </div>
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-sm font-medium">Destination *</Label>
              <Controller
                name="destination"
                control={control}
                render={({ field }) => (
                  <Input {...field} placeholder="e.g., Cairo, Egypt" className="mt-2" />
                )}
              />
              <FieldError message={errors.destination?.message} />
            </div>

            <div>
              <Label className="text-sm font-medium">Date From *</Label>
              <Controller
                name="dateFrom"
                control={control}
                render={({ field }) => (
                  <Input {...field} type="date" className="mt-2" />
                )}
              />
              <FieldError message={errors.dateFrom?.message} />
            </div>

            <div>
              <Label className="text-sm font-medium">Date To *</Label>
              <Controller
                name="dateTo"
                control={control}
                render={({ field }) => (
                  <Input {...field} type="date" className="mt-2" />
                )}
              />
              <FieldError message={errors.dateTo?.message} />
            </div>
          </div>

          {/* Trip Services — multi-select (Hotel & Flight only) */}
          {travelType === "hotel_flight_reservation" && <div>
            <Label className="text-sm font-medium">Trip Services</Label>
            <p className="text-xs text-muted-foreground mb-2">Select all that apply</p>
            <div className="flex gap-3 flex-wrap">
              {TRIP_SERVICES.map((service) => {
                const checked = tripServices.includes(service)
                return (
                  <button
                    key={service}
                    type="button"
                    onClick={() => {
                      const current = watch("tripServices") || []
                      if (checked) {
                        setValue("tripServices", current.filter((s) => s !== service))
                        if (service === "Hotel") setHotelPhotoFile(null)
                        if (service === "Flight") setFlightPhotoFile(null)
                      } else {
                        setValue("tripServices", [...current, service])
                      }
                    }}
                    className={cn(
                      "px-4 py-2 rounded-lg border-2 font-medium text-sm transition-all",
                      checked
                        ? "border-teal-500 bg-teal-50 text-teal-900"
                        : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                    )}
                  >
                    {service === "Hotel" ? "🏨" : "✈️"} {service}
                  </button>
                )
              })}
            </div>
          </div>}

          {/* Hotel fields */}
          {travelType === "hotel_flight_reservation" && hotelSelected && (
            <div className="space-y-3 p-4 bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 rounded-lg">
              <p className="text-sm font-semibold text-teal-800 dark:text-teal-300">🏨 Hotel Details</p>
              <div>
                <Label className="text-sm font-medium">Hotel Name or Link</Label>
                <Controller
                  name="hotelNameOrLink"
                  control={control}
                  render={({ field }) => (
                    <Input
                      {...field}
                      placeholder="e.g., Hilton Cairo or https://booking.com/..."
                      className="mt-2"
                    />
                  )}
                />
              </div>
              <div>
                <Label className="text-sm font-medium">Hotel Photo / Screenshot (Optional)</Label>
                <FileDropArea className="mt-2">
                  <input
                    type="file"
                    id="hotel-photo"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setHotelPhotoFile(e.target.files?.[0] ?? null)}
                  />
                  {hotelPhotoFile ? (
                    <div className="flex items-center gap-2 p-2 bg-white dark:bg-gray-800 border rounded-lg">
                      <span className="text-sm flex-1 truncate">{hotelPhotoFile.name}</span>
                      <span className="text-xs text-gray-400">{(hotelPhotoFile.size / 1024).toFixed(0)} KB</span>
                      <button type="button" onClick={() => setHotelPhotoFile(null)} className="text-red-500 hover:text-red-700">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => document.getElementById("hotel-photo")?.click()}
                      className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                      <Upload className="h-4 w-4" />
                      Drop a photo or PDF here, or browse
                    </button>
                  )}
                </FileDropArea>
              </div>
            </div>
          )}

          {/* Flight fields */}
          {travelType === "hotel_flight_reservation" && flightSelected && (
            <div className="space-y-3 p-4 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg">
              <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">✈️ Flight Details</p>
              <div>
                <Label className="text-sm font-medium">Flight or Link</Label>
                <Controller
                  name="flightNameOrLink"
                  control={control}
                  render={({ field }) => (
                    <Input
                      {...field}
                      placeholder="e.g., EgyptAir MS-777 or https://egyptair.com/..."
                      className="mt-2"
                    />
                  )}
                />
              </div>
              <div>
                <Label className="text-sm font-medium">Flight Photo / Screenshot (Optional)</Label>
                <FileDropArea className="mt-2">
                  <input
                    type="file"
                    id="flight-photo"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setFlightPhotoFile(e.target.files?.[0] ?? null)}
                  />
                  {flightPhotoFile ? (
                    <div className="flex items-center gap-2 p-2 bg-white dark:bg-gray-800 border rounded-lg">
                      <span className="text-sm flex-1 truncate">{flightPhotoFile.name}</span>
                      <span className="text-xs text-gray-400">{(flightPhotoFile.size / 1024).toFixed(0)} KB</span>
                      <button type="button" onClick={() => setFlightPhotoFile(null)} className="text-red-500 hover:text-red-700">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => document.getElementById("flight-photo")?.click()}
                      className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                    >
                      <Upload className="h-4 w-4" />
                      Drop a photo or PDF here, or browse
                    </button>
                  )}
                </FileDropArea>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Trip Costs & Advance Payment — Hotel & Flight only */}
      {travelType === "hotel_flight_reservation" && <Card>
        <SectionHeader icon={DollarSign} title="Trip Costs" subtitle="Enter all amounts in the selected currency or its equivalent" />
        <CardContent className="space-y-6 pt-6">

          {/* Currency — top of section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-sm font-medium">Currency *</Label>
              <Controller
                name="currency"
                control={control}
                render={({ field }) => (
                  <select
                    {...field}
                    className="w-full px-3 py-2 border rounded-lg mt-2 text-sm"
                    onChange={(e) => {
                      field.onChange(e)
                      setValue("paymentCurrency", e.target.value as "USD" | "EUR")
                    }}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                )}
              />
            </div>
            <div className="flex items-end pb-1">
              <p className="text-xs text-muted-foreground leading-relaxed">
                All cost fields below must be entered in <span className="font-semibold text-foreground">{watch("currency")}</span>.
                If a cost is in a different currency, please enter the equivalent amount in {watch("currency")} at the time of request.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
            <div>
              <Label className="text-sm font-medium">Trip Allowance *</Label>
              <Controller
                name="tripAllowance"
                control={control}
                render={({ field }) => (
                  <div className="relative mt-2">
                    <Input {...field} type="number" min="0" step="0.01" className="pr-14"
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">{watch("currency")}</span>
                  </div>
                )}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Air Ticket *</Label>
              <Controller
                name="airTicket"
                control={control}
                render={({ field }) => (
                  <div className="relative mt-2">
                    <Input {...field} type="number" min="0" step="0.01" className="pr-14"
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">{watch("currency")}</span>
                  </div>
                )}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Hotel *</Label>
              <Controller
                name="hotel"
                control={control}
                render={({ field }) => (
                  <div className="relative mt-2">
                    <Input {...field} type="number" min="0" step="0.01" className="pr-14"
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">{watch("currency")}</span>
                  </div>
                )}
              />
            </div>

            <div>
              <Label className="text-sm font-medium">Transportation / Car Rental *</Label>
              <Controller
                name="transportationCarRental"
                control={control}
                render={({ field }) => (
                  <div className="relative mt-2">
                    <Input {...field} type="number" min="0" step="0.01" className="pr-14"
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">{watch("currency")}</span>
                  </div>
                )}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label className="text-sm font-medium">Others (Specify)</Label>
              <Controller
                name="others"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    placeholder="e.g., Visa processing fee — leave blank if none"
                    className="mt-2"
                  />
                )}
              />
            </div>

            {othersText.trim() && (
              <div>
                <Label className="text-sm font-medium">Others Amount *</Label>
                <Controller
                  name="othersAmount"
                  control={control}
                  render={({ field }) => (
                    <div className="relative mt-2">
                    <Input
                      {...field}
                      type="number"
                      min="0"
                      step="0.01"
                      className="pr-14"
                      placeholder="Enter amount for the above"
                      onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">{watch("currency")}</span>
                    </div>
                  )}
                />
                {othersText.trim() && !othersAmount && (
                  <p className="flex items-center gap-1 text-xs text-red-500 mt-1">
                    <AlertCircle className="h-3 w-3" />
                    Amount is required when Others is specified
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="pt-4 border-t">
            <Label className="text-sm font-medium font-semibold">Estimated Total Costs</Label>
            <div className="mt-2 px-3 py-2 border rounded-lg bg-blue-50 text-blue-900 font-semibold dark:bg-blue-950/30 dark:text-blue-200 w-full sm:w-1/2">
              {(Number(watch("estimatedTotalCosts")) || 0).toFixed(2)} {watch("currency")}
            </div>
          </div>
        </CardContent>
      </Card>}

      {travelType === "hotel_flight_reservation" && <Card>
        <SectionHeader icon={DollarSign} title="Advance Payment" subtitle="If needed — specify how you'd like to receive the advance" />
        <CardContent className="space-y-5 pt-6">

          {/* Method selector — 3 options */}
          <div>
            <Label className="text-sm font-medium">Preferred Payment Method *</Label>
            <div className="grid grid-cols-3 gap-3 mt-3">
              <Controller
                name="paymentMethod"
                control={control}
                render={({ field }) => (
                  <>
                    <button
                      type="button"
                      onClick={() => { field.onChange("cash"); setValue("creditCardAmount", 0) }}
                      className={cn(
                        "px-4 py-3 rounded-lg border-2 font-medium transition-all text-left",
                        field.value === "cash"
                          ? "border-teal-500 bg-teal-50 text-teal-900"
                          : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                      )}
                    >
                      💵 Cash
                      <p className="text-xs text-muted-foreground mt-1">Full amount in cash</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => { field.onChange("company_credit_card"); setValue("cashAmount", 0) }}
                      className={cn(
                        "px-4 py-3 rounded-lg border-2 font-medium transition-all text-left",
                        field.value === "company_credit_card"
                          ? "border-teal-500 bg-teal-50 text-teal-900"
                          : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                      )}
                    >
                      💳 Credit Card
                      <p className="text-xs text-muted-foreground mt-1">Company credit card</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange("both")}
                      className={cn(
                        "px-4 py-3 rounded-lg border-2 font-medium transition-all text-left",
                        field.value === "both"
                          ? "border-teal-500 bg-teal-50 text-teal-900"
                          : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                      )}
                    >
                      💵💳 Both
                      <p className="text-xs text-muted-foreground mt-1">Split between both</p>
                    </button>
                  </>
                )}
              />
            </div>
            <FieldError message={errors.paymentMethod?.message} />
          </div>

          {/* Advance amount — free entry, not locked to estimated total */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t">
            {paymentMethod !== "both" && (
              <div>
                <Label className="text-sm font-medium">Advance Amount ({watch("currency")})</Label>
                <Controller
                  name="paymentAmount"
                  control={control}
                  render={({ field }) => (
                    <div className="relative mt-2">
                      <Input
                        {...field}
                        type="number"
                        min="0"
                        step="0.01"
                        className="pr-14"
                        placeholder="0.00"
                        onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">
                        {watch("currency")}
                      </span>
                    </div>
                  )}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Enter the amount you need in advance.
                </p>
              </div>
            )}
          </div>

          {/* Split: Cash + Credit Card breakdown */}
          {paymentMethod === "both" && (
            <div className="space-y-4 p-4 bg-gray-50 dark:bg-gray-900/30 rounded-lg border">
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Enter the advance amount split between:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-sm font-medium">💵 Cash Amount ({watch("currency")})</Label>
                  <Controller
                    name="cashAmount"
                    control={control}
                    render={({ field }) => (
                      <div className="relative mt-2">
                        <Input
                          {...field}
                          type="number"
                          min="0"
                          step="0.01"
                          className="pr-14"
                          placeholder="0.00"
                          onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">
                          {watch("currency")}
                        </span>
                      </div>
                    )}
                  />
                </div>
                <div>
                  <Label className="text-sm font-medium">💳 Credit Card Amount ({watch("currency")})</Label>
                  <Controller
                    name="creditCardAmount"
                    control={control}
                    render={({ field }) => (
                      <div className="relative mt-2">
                        <Input
                          {...field}
                          type="number"
                          min="0"
                          step="0.01"
                          className="pr-14"
                          placeholder="0.00"
                          onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground pointer-events-none">
                          {watch("currency")}
                        </span>
                      </div>
                    )}
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>}

      {/* Attachments */}
      <Card>
        <CardHeader className="pb-4 border-b">
          <CardTitle className="text-base">Required Documents</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          {attachmentError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              {attachmentError}
            </div>
          )}

          {travelType === "visa_application" && (
            <AttachmentUploadZone
              label="Aman Sticker"
              required
              value={amanStickerFile || undefined}
              storedName={storedAttachmentName("amanSticker")}
              onChange={setAmanStickerFile}
            />
          )}
          <AttachmentUploadZone
            label="Passport"
            required
            value={passportFile || undefined}
            storedName={storedAttachmentName("passport")}
            onChange={setPassportFile}
          />

          <div>
            <Label className="text-sm font-medium">Additional Attachments (Optional)</Label>
            <FileDropArea className="mt-2 space-y-2">
              <input
                type="file"
                className="hidden"
                id="additional-files"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.currentTarget.files ?? [])
                  setAdditionalFiles(current => [...current, ...files])
                  e.currentTarget.value = ""
                }}
              />
              <button
                type="button"
                onClick={() => document.getElementById("additional-files")?.click()}
                className="w-full px-4 py-3 border-2 border-dashed rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2 text-sm font-medium text-gray-700"
              >
                <Upload className="h-4 w-4" />
                Drop files here or browse
              </button>
              {additionalFiles.length > 0 && (
                <div className="space-y-2">
                  {additionalFiles.map((file, idx) => (
                    <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded">
                      <span className="text-sm flex-1 truncate">{file.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAdditionalFiles(additionalFiles.filter((_, i) => i !== idx))
                        }
                        className="text-gray-500 hover:text-red-500"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </FileDropArea>
          </div>
        </CardContent>
      </Card>

      {/* Notes & CC */}
      <Card>
        <CardHeader className="pb-4 border-b">
          <CardTitle className="text-base">Additional Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <div>
            <Label className="text-sm font-medium">Notes</Label>
            <Controller
              name="notes"
              control={control}
              render={({ field }) => (
                <Textarea {...field} placeholder="Internal notes..." className="mt-2" />
              )}
            />
          </div>
        </CardContent>
      </Card>

      {/* HR Letter Request Card */}
      <Card className="border-l-4" style={{ borderLeftColor: BRAND }}>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5" style={{ color: BRAND }} />
            Additional Requirements
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Controller
            name="needsHrLetter"
            control={control}
            render={({ field }) => (
              <label className={cn("flex items-center gap-3 p-3 rounded transition-colors", peopleTeamAvailable ? "cursor-pointer hover:bg-gray-50" : "cursor-not-allowed bg-slate-50 opacity-70")}>
                <input
                  type="checkbox"
                  checked={field.value ?? false}
                  onChange={(e) => field.onChange(e.target.checked)}
                  disabled={!peopleTeamAvailable}
                  className="h-4 w-4 rounded cursor-pointer disabled:cursor-not-allowed"
                  style={{ accentColor: BRAND }}
                />
                <div className="flex-1">
                  <span className="text-sm font-medium text-gray-900">
                    I need an HR Letter for this business trip
                  </span>
                  <p className="text-xs text-gray-600 mt-1">{peopleTeamAvailable ? "People Team will prepare a formal business trip letter after your request is approved" : peopleTeamMessage}</p>
                </div>
              </label>
            )}
          />
          {needsHrLetter && (
            <div className="pt-1 pl-3 border-l-2" style={{ borderLeftColor: BRAND }}>
              <AttachmentUploadZone
                label="Invitation Letter"
                required
                value={invitationLetterFile ?? undefined}
                storedName={storedAttachmentName("invitationLetter")}
                onChange={setInvitationLetterFile}
              />
              <p className="text-xs text-gray-500 mt-2">
                Official invitation from the host organization — HR needs this to prepare your letter.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* CC Notifications Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">CC Recipients</CardTitle>
        </CardHeader>
        <CardContent>
          <Controller
            name="ccEmails"
            control={control}
            render={({ field }) => (
              <CcEmailsField value={field.value ?? []} onChange={field.onChange} />
            )}
          />
        </CardContent>
      </Card>

      {/* Form Actions */}
      <div className="flex gap-3 justify-end form-footer">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel ?? (() => router.push("/travel"))}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSubmitting}
          style={{ backgroundColor: BRAND }}
          className="text-white"
        >
          {editingRequest ? (isSubmitting ? "Saving..." : "Save Changes") : (isSubmitting ? "Submitting..." : "Submit Request")}
        </Button>
      </div>
    </form>
  )
}
