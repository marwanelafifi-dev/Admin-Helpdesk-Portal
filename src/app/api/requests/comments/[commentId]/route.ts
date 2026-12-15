import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { commentsStore } from "@/lib/commentsStore"
import { canAccessRequest } from "@/lib/requestAccess"

type Context = { params: Promise<{ commentId: string }> }

async function commentForChange(req: NextRequest, context: Context) {
  const session = await auth()
  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) }
  }

  const { commentId } = await context.params
  const requestId = req.nextUrl.searchParams.get("requestId")
  if (!requestId) {
    return { error: NextResponse.json({ error: "requestId is required" }, { status: 400 }) }
  }
  if (!canAccessRequest(session.user, requestId)) {
    return { error: NextResponse.json({ error: "Access restricted" }, { status: 403 }) }
  }

  const comment = commentsStore.getComments(requestId).find(item => item.id === commentId)
  if (!comment) {
    return { error: NextResponse.json({ error: "Comment not found" }, { status: 404 }) }
  }
  if (comment.authorId !== session.user.id) {
    return { error: NextResponse.json({ error: "Only the author can change this comment" }, { status: 403 }) }
  }
  return { requestId, commentId, authorId: session.user.id }
}

export async function DELETE(req: NextRequest, context: Context) {
  try {
    const target = await commentForChange(req, context)
    if (target.error) return target.error

    if (!commentsStore.deleteComment(target.requestId, target.commentId, target.authorId)) {
      return NextResponse.json({ error: "Comment not found" }, { status: 404 })
    }
    return NextResponse.json({ message: "Comment deleted successfully" })
  } catch (error) {
    console.error("Failed to delete request comment", error)
    return NextResponse.json({ error: "Failed to delete comment" }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, context: Context) {
  try {
    const body = await req.json().catch(() => null)
    const target = await commentForChange(req, context)
    if (target.error) return target.error

    const content = typeof body?.content === "string" ? body.content.trim() : ""
    if (!content) {
      return NextResponse.json({ error: "Comment content is required" }, { status: 400 })
    }
    const comment = commentsStore.updateComment(target.requestId, target.commentId, target.authorId, content)
    if (!comment) return NextResponse.json({ error: "Comment not found" }, { status: 404 })
    return NextResponse.json({ data: comment })
  } catch (error) {
    console.error("Failed to edit request comment", error)
    return NextResponse.json({ error: "Failed to update comment" }, { status: 500 })
  }
}
