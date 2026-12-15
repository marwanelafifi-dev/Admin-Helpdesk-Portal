/**
 * POST /api/requests/[id]/attachments/upload
 * Upload attachment file and create metadata entry
 */

import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { uploadFile } from '@/lib/fileStorage'
import { attachmentStore } from '@/lib/attachmentStore'
import { canModifyRequestAttachments } from '@/lib/requestAccess'

const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100 MB

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: requestId } = await params
    if (!requestId || !/^[a-z0-9][a-z0-9._-]*$/i.test(requestId)) {
      return NextResponse.json({ error: 'Invalid request ID' }, { status: 400 })
    }
    if (!canModifyRequestAttachments(session.user, requestId)) {
      return NextResponse.json({ error: 'Attachment changes are not permitted.' }, { status: 403 })
    }

    const formData = await request.formData()
    const file = formData.get('file')

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds ${MAX_FILE_SIZE / 1024 / 1024} MB limit` },
        { status: 413 }
      )
    }

    const buffer = await file.arrayBuffer()
    // Approval or access may have changed while receiving the upload.
    if (!canModifyRequestAttachments(session.user, requestId)) {
      return NextResponse.json({ error: 'Attachment changes are not permitted.' }, { status: 403 })
    }
    const stored = await uploadFile(requestId, file.name, Buffer.from(buffer))

    const metadata = attachmentStore.add({
      id: `att-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      requestId,
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
      filePath: stored.filePath,
      uploadedBy: session.user.email,
      uploadedAt: new Date().toISOString(),
      checksum: stored.checksum,
    })

    return NextResponse.json(metadata)
  } catch (err) {
    console.error('Upload error:', err)
    return NextResponse.json(
      { error: 'Failed to upload file' },
      { status: 500 }
    )
  }
}
