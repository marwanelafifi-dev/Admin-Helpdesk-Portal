import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { attachmentStore } from "@/lib/attachmentStore"
import { attachmentResponseHeaders } from "@/lib/attachmentResponse"
import { downloadFile } from "@/lib/fileStorage"
import { canAccessRequest } from "@/lib/requestAccess"

export const runtime = "nodejs"

/**
 * GET /api/requests/:id/attachments/:index/download
 *
 * Forces a file download (Content-Disposition: attachment).
 * Used for the Download button on the attachments tab.
 * Serves the file from server disk via the attachmentStore metadata.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; index: string }> }
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { id, index } = await params
  if (!canAccessRequest(session.user, id)) {
    return NextResponse.json({ error: "Access restricted" }, { status: 403 })
  }

  const serverAtt = attachmentStore.getById(index)
  if (!serverAtt || serverAtt.requestId !== id) {
    return NextResponse.json({ error: "Attachment not found" }, { status: 404 })
  }

  try {
    const buffer = downloadFile(serverAtt.filePath)
    return new NextResponse(new Uint8Array(buffer), {
      headers: attachmentResponseHeaders(serverAtt.fileName, serverAtt.mimeType, true),
    })
  } catch {
    return NextResponse.json({ error: "File not found on disk" }, { status: 404 })
  }
}
