import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { attachmentStore } from "@/lib/attachmentStore"
import { attachmentResponseHeaders } from "@/lib/attachmentResponse"
import { downloadFile } from "@/lib/fileStorage"
import { linkedTravelLetterDocument } from "@/lib/hrTravelLetterPolicy"
import { canAccessRequest } from "@/lib/requestAccess"
import { requestStore } from "@/lib/requestStore"

export const runtime = "nodejs"

export async function GET(request: Request, { params }: { params: Promise<{ id: string; document: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id, document } = await params
  const notFound = () => NextResponse.json({ error: "Document not found" }, { status: 404 })
  if (document !== "passport" && document !== "invitation") return notFound()

  const letter = requestStore.get(id)
  if (letter?.module !== "hr_travel_letter" || !canAccessRequest(session.user, id)) return notFound()

  const travelId = letter.payload.linkedTravelRequestId
  const travel = typeof travelId === "string" ? requestStore.get(travelId) : undefined
  const reference = travel && linkedTravelLetterDocument(travel, letter, document)
  if (!travel || !reference || typeof reference.id !== "string") return notFound()

  const stored = attachmentStore.getById(reference.id)
  let buffer: Buffer
  let mime: string
  let name: string
  try {
    if (stored) {
      if (stored.requestId !== travel.id) return notFound()
      buffer = downloadFile(stored.filePath)
      mime = stored.mimeType
      name = stored.fileName
    } else {
      // Legacy uploads stored their bytes in the original Travel request.
      const data = typeof reference.url === "string" && /^data:([^;,]+)?(;base64)?,(.*)$/.exec(reference.url)
      if (!data) return notFound()
      buffer = data[2] ? Buffer.from(data[3], "base64") : Buffer.from(decodeURIComponent(data[3]))
      mime = data[1] ?? "application/octet-stream"
      name = typeof reference.name === "string" ? reference.name : document
    }
  } catch {
    return notFound()
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: attachmentResponseHeaders(name, mime, new URL(request.url).searchParams.get("download") === "1"),
  })
}
