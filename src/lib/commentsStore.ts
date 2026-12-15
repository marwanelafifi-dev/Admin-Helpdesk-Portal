import fs from "fs"
import path from "path"
import { textMatchesSearch } from "@/lib/utils"
import { fileRevision } from "@/lib/fileRevision"

export interface StoredComment {
  id: string
  content: string
  authorId: string
  author?: {
    id: string
    name: string
    email: string
    picture?: string
  }
  attachments?: Array<{
    id: string
    name: string
    url: string
    sizeBytes: number
  }>
  createdAt: string
  updatedAt?: string
}

type CommentsData = Record<string, StoredComment[]>

const STORE_PATH = path.join(process.cwd(), "data", "comments.json")

function readFromDisk(): CommentsData {
  try {
    const dir = path.dirname(STORE_PATH)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    if (!fs.existsSync(STORE_PATH)) return {}
    return JSON.parse(fs.readFileSync(STORE_PATH, "utf-8"))
  } catch {
    return {}
  }
}

function writeToDisk(data: CommentsData) {
  const dir = path.dirname(STORE_PATH)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8")
}

class CommentsStoreManager {
  private snapshot: CommentsData = {}
  private revision: string | undefined

  private get store(): CommentsData {
    const revision = fileRevision(STORE_PATH)
    if (revision !== this.revision) this.store = readFromDisk()
    return this.snapshot
  }

  private set store(data: CommentsData) {
    this.snapshot = data
    this.revision = fileRevision(STORE_PATH)
  }

  constructor() {
    this.store = readFromDisk()
    console.log(`[CommentsStore] Loaded ${Object.keys(this.store).length} request threads from disk`)
  }

  getComments(requestId: string): StoredComment[] {
    return this.store[requestId] || []
  }

  addComment(requestId: string, comment: StoredComment): StoredComment {
    const next = { ...this.store, [requestId]: [comment, ...this.getComments(requestId)] }
    writeToDisk(next)
    this.store = next
    console.log(`[CommentsStore] addComment(${requestId}): now has ${this.store[requestId].length} comments`)
    return comment
  }

  deleteComment(requestId: string, commentId: string, authorId: string): boolean {
    const comments = this.getComments(requestId)
    const remaining = comments.filter(comment => comment.id !== commentId || comment.authorId !== authorId)
    if (remaining.length === comments.length) return false

    const next = { ...this.store, [requestId]: remaining }
    writeToDisk(next)
    this.store = next
    return true
  }

  updateComment(requestId: string, commentId: string, authorId: string, content: string): StoredComment | null {
    const comments = this.getComments(requestId)
    const index = comments.findIndex(comment => comment.id === commentId && comment.authorId === authorId)
    if (index === -1) return null

    const comment = { ...comments[index], content, updatedAt: new Date().toISOString() }
    const updated = comments.slice()
    updated[index] = comment
    const next = { ...this.store, [requestId]: updated }
    writeToDisk(next)
    this.store = next
    return comment
  }

  getAllComments(): Record<string, StoredComment[]> {
    return { ...this.store }
  }

  searchByContent(query: string): string[] {
    if (!query.trim()) return []
    const matchingIds: string[] = []
    for (const [requestId, comments] of Object.entries(this.store)) {
      if (comments.some((c) => textMatchesSearch(c.content, query))) {
        matchingIds.push(requestId)
      }
    }
    return matchingIds
  }

  /** Match comment text and the names of files attached to comments. */
  searchByTextOrAttachmentName(query: string): string[] {
    if (!query.trim()) return []
    const matchingIds: string[] = []
    for (const [requestId, comments] of Object.entries(this.store)) {
      if (comments.some((comment) =>
        textMatchesSearch(comment.content, query)
        || (comment.attachments ?? []).some((attachment) => textMatchesSearch(attachment.name, query))
      )) {
        matchingIds.push(requestId)
      }
    }
    return matchingIds
  }
}

// Global singleton — survives Next.js hot-reload in dev, persists across API calls in prod
declare global {
  var __commentsStore: CommentsStoreManager | undefined
}

export const commentsStore = global.__commentsStore ?? new CommentsStoreManager()
if (!global.__commentsStore) {
  global.__commentsStore = commentsStore
}
