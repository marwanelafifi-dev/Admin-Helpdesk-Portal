import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { notifySavedComment, notifySavedRequest } from "@/lib/requestEventEmail"
import { resumeFinanceOnRequesterAttachment } from "@/lib/financeRequiredDocuments"
import { publicBaseUrl } from "@/lib/publicBaseUrl"
import { requestStore } from "@/lib/requestStore"
import { commentsStore } from '@/lib/commentsStore'
import { canAccessRequest } from '@/lib/requestAccess'
import { isDocumentDraft } from '@/lib/requestWritePolicy'
import { findUserByEmail, findUserById } from '@/lib/userStore'
import { REQUIRED_DOCUMENTS_STATUS } from "@/modules/finance/requiredDocuments"

function withAuthorPicture<T extends { authorId: string; author?: { id: string; name: string; email: string; picture?: string } }>(comment: T): T {
  if (comment.author?.picture) return comment

  const user = findUserById(comment.authorId)
    ?? (comment.author?.email ? findUserByEmail(comment.author.email) : undefined)
  if (!user?.image) return comment

  return {
    ...comment,
    author: {
      id: comment.author?.id ?? comment.authorId,
      name: comment.author?.name ?? user.name,
      email: comment.author?.email ?? user.email,
      picture: user.image,
    },
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const requestId = req.nextUrl.searchParams.get('requestId')
    const limit = parseInt(req.nextUrl.searchParams.get('limit') || '50', 10)
    const offset = parseInt(req.nextUrl.searchParams.get('offset') || '0', 10)

    console.log(`[API] GET /api/requests/comments?requestId=${requestId}`)

    if (!requestId) {
      return NextResponse.json(
        { error: 'requestId is required' },
        { status: 400 }
      )
    }
    if (!canAccessRequest(session.user, requestId)) {
      return NextResponse.json({ error: 'Access restricted' }, { status: 403 })
    }

    const allComments = commentsStore.getComments(requestId)
    const paginated = allComments.slice(offset, offset + limit).map(withAuthorPicture)

    console.log(`[API] Returning ${paginated.length} comments for request ${requestId}`)

    return NextResponse.json({
      data: paginated,
      total: allComments.length,
      limit,
      offset,
    })
  } catch (error) {
    console.error('GET /api/requests/comments error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch comments' },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const formData = await req.formData()
    const requestId = (formData.get('requestId') as string)?.trim()
    const content = (formData.get('content') as string)?.trim() ?? ''
    const authorId = (formData.get('authorId') as string)?.trim()
    const files = formData.getAll('files') as File[]

    const hasContent = content.length > 0
    const hasFiles = files.length > 0

    console.log('POST /api/requests/comments:', {
      requestId,
      contentLength: content.length,
      authorId,
      filesCount: files.length,
    })

    if (!requestId || !authorId || (!hasContent && !hasFiles)) {
      const missing = []
      if (!requestId) missing.push('requestId')
      if (!authorId) missing.push('authorId')
      if (!hasContent && !hasFiles) missing.push('content or attachment')
      console.error('Missing fields:', missing)
      return NextResponse.json(
        { error: `Missing fields: ${missing.join(', ')}` },
        { status: 400 }
      )
    }
    if (authorId !== session.user.id || !canAccessRequest(session.user, requestId)) {
      return NextResponse.json({ error: 'Access restricted' }, { status: 403 })
    }

    // Create comment ID
    const submissionId = formData.get("submissionId")
    if (submissionId !== null && (typeof submissionId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(submissionId))) {
      return NextResponse.json({ error: "Invalid comment submission ID" }, { status: 400 })
    }
    const commentId = "CMT-" + (submissionId || crypto.randomUUID())

    // Process file attachments
    const attachments = []
    if (files.length > 0) {
      for (const file of files) {
        const bytes = await file.arrayBuffer()
        const buffer = Buffer.from(bytes)
        const dataUrl = `data:${file.type};base64,${buffer.toString('base64')}`

        attachments.push({
          id: `ATT-${Date.now()}-${Math.random()}`,
          name: file.name,
          url: dataUrl,
          sizeBytes: file.size,
        })
      }
    }

    const comment = {
      id: commentId,
      content,
      authorId,
      author: {
        id: session.user.id,
        name: session.user.name || session.user.email || 'User',
        email: session.user.email || '',
      },
      attachments: attachments.length > 0 ? attachments : undefined,
      createdAt: new Date().toISOString(),
    }

    const request = requestStore.get(requestId)
    if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 })
    if (!canAccessRequest(session.user, requestId)) {
      return NextResponse.json({ error: "Access restricted" }, { status: 403 })
    }
    if (isDocumentDraft(request)) {
      return NextResponse.json({ error: "Submit the request before adding comments." }, { status: 409 })
    }
    const prior = commentsStore.getComments(requestId).find(item => item.id === commentId)
    if (prior && prior.authorId !== session.user.id) {
      return NextResponse.json({ error: "Comment ID already used" }, { status: 409 })
    }
    const saved = prior ?? commentsStore.addComment(requestId, comment)
    const origin = publicBaseUrl(req).origin
    let resumedRequest: ReturnType<typeof resumeFinanceOnRequesterAttachment> = null
    let warning: string | undefined
    if (request.status === REQUIRED_DOCUMENTS_STATUS) {
      try {
        resumedRequest = resumeFinanceOnRequesterAttachment(requestId, saved)
      } catch (error) {
        console.error("[finance-documents] Comment saved but the request could not resume", requestId, error)
        warning = "Your comment was saved. Finance could not automatically resume this request."
      }
    }
    if (!prior) await notifySavedComment(resumedRequest ?? request, saved, origin)
    if (resumedRequest) {
      await notifySavedRequest(request, resumedRequest, session.user, origin).catch(error => {
        console.error("[finance-documents] Request resumed but status notification failed", requestId, error)
      })
    }

    return NextResponse.json({ data: withAuthorPicture(saved), resumedRequest: resumedRequest ?? undefined, warning }, { status: prior ? 200 : 201 })
  } catch (error) {
    console.error('POST /api/requests/comments error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create comment' },
      { status: 500 }
    )
  }
}
