"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import type { FieldValues, UseFormReset } from "react-hook-form"
import { VisaApplicationFormSchema, HotelFlightReservationFormSchema } from "@/modules/travel/travel.schema"

/** Prefill a new form only from a request owned by the signed-in user. */
export function useDuplicateRequest<T extends FieldValues>(module: string, reset: UseFormReset<T>, titleField = "requestTitle") {
  const { data: session } = useSession()
  const [source, setSource] = useState<{ title: string; payload: Record<string, any> } | null>(null)
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (!module || query.has("id")) return
    const id = query.get("duplicate")
    const email = session?.user?.email?.trim().toLowerCase()
    if (!id || !email) return
    const controller = new AbortController()
    void fetch(`/api/requests?id=${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        const request = data?.request
        if (!request || request.module !== module || request.status === "draft" || request.requesterEmail?.trim().toLowerCase() !== email) return
        const { attachments: _attachments, amanSticker: _amanSticker, passport: _passport,
          hotelPhoto: _hotelPhoto, flightPhoto: _flightPhoto, invitationLetter: _invitationLetter,
          additionalAttachments: _additionalAttachments, ...payload } = request.payload || {}
        const approvers = payload.approvers
        let values = module === "shipping" ? { ...payload, approvers: {
          directManager: approvers?.directManager?.userId || "",
          techManager: approvers?.techManager?.map((person: any) => person.userId) || [],
          pm: approvers?.pm?.map((person: any) => person.userId) || [],
        } } : payload
        if (module === "travel") {
          const schema = payload.travelType === "hotel_flight_reservation" ? HotelFlightReservationFormSchema : VisaApplicationFormSchema
          values = Object.fromEntries(Object.entries(values).filter(([key]) => key in schema.shape))
        }
        reset({ ...values, [titleField]: "", ...(module === "travel" ? {} : { attachments: [] }) } as any)
        setSource({ title: request.title, payload })
      }).catch(() => {})
    return () => controller.abort()
  }, [module, reset, session?.user?.email, titleField])
  return source
}
