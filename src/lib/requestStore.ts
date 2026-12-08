import fs from "fs"
import { randomUUID } from "crypto"
import type { DecisionEmail } from "./decisionEmailTypes"
import path from "path"
import type { EngineRequest } from "@/services/engineService"
import { hasRecordedApproval } from "@/lib/approvalRules"
import { requestTombstoneStore } from "@/lib/requestTombstoneStore"

/**
 * Server-side JSON store for requests — the shared source of truth across
 * all users. Mirrors the pattern used by data/comments.json and
 * data/feedback.json. Loaded into memory at module-load time; every write
 * also flushes to disk so the data survives container restarts.
 */

const STORE_PATH = path.join(process.cwd(), "data", "requests.json")

const MODULE_ID_PREFIX: Record<string, string> = {
  maintenance: "ADM-MNT",
  purchase: "ADM-PRC",
  event: "ADM-EVT",
  travel: "ADM-TRV",
  general: "ADM-GEN",
  hr_general: "HR-GEN",
  hr_letter: "HR-LTR",
  hr_travel_letter: "HR-LTR",
  finance_reimbursement: "FIN-GRF",
  finance_travel_reimbursement: "FIN-TRF",
  finance_invoice_payment: "FIN-INV",
}

/**
 * A request ID identifies its owning function, precise request type, and the
 * month it was submitted. The numeric sequence is therefore independent for
 * each function/module/month scope, while always remaining four digits.
 */
function requestIdPrefix(request: EngineRequest): string {
  if (request.module === "shipping") {
    return (request.payload as { direction?: string })?.direction === "sending"
      ? "ADM-SHP-EXP"
      : "ADM-SHP-IMP"
  }

  if (request.module === "hr") {
    return (request.payload as { hrType?: string })?.hrType === "offboarding"
      ? "HR-OFF"
      : "HR-ONB"
  }

  return MODULE_ID_PREFIX[request.module] ?? "SYS-REQ"
}

type StoredRequest = EngineRequest & { decisionEmailJobs?: DecisionEmail[] }
const lockfile: { lockSync(path: string, options: { realpath: boolean; stale: number }): () => void } = require("proper-lockfile")

// Delivery state and recipient lists are server-owned even when a client saves a full request.
function publicRequest({ decisionEmailJobs: _jobs, ...request }: StoredRequest): EngineRequest {
  return request
}

function readRows(): StoredRequest[] {
  try {
    const rows = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"))
    if (!Array.isArray(rows)) throw new Error("Invalid request store")
    return rows
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
}

class RequestStore {
  private rows: StoredRequest[] = []
  private revision = ""

  private read(): StoredRequest[] {
    const stat = fs.statSync(STORE_PATH, { throwIfNoEntry: false, bigint: true })
    const revision = stat ? [stat.ino, stat.mtimeNs, stat.size].join(":") : "missing"
    if (revision !== this.revision) {
      this.rows = readRows()
      this.revision = revision
    }
    return this.rows
  }

  // Lock only the synchronous read/modify/rename. SMTP always runs outside this transaction.
  private change<T>(edit: (rows: StoredRequest[]) => T, dirty: (result: T) => boolean = () => true): T {
    fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true })
    let release: () => void
    const deadline = performance.now() + 3000
    const wait = new Int32Array(new SharedArrayBuffer(4))
    for (;;) {
      try { release = lockfile.lockSync(STORE_PATH, { realpath: false, stale: 60_000 }); break }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ELOCKED" || performance.now() >= deadline) throw error
        Atomics.wait(wait, 0, 0, 20)
      }
    }
    try {
      const rows = readRows()
      const result = edit(rows)
      if (dirty(result)) {
        const tmp = STORE_PATH + "." + randomUUID() + ".tmp"
        try {
          fs.writeFileSync(tmp, JSON.stringify(rows, null, 2), { mode: 0o600, flush: true })
          // Windows virus scanners can briefly hold the previous file open.
          for (let attempt = 0; ; attempt++) {
            try { fs.renameSync(tmp, STORE_PATH); break }
            catch (error) {
              const code = (error as NodeJS.ErrnoException).code ?? ""
              if (process.platform !== "win32" || !["EPERM", "EBUSY", "EACCES"].includes(code) || attempt >= 10) throw error
              Atomics.wait(wait, 0, 0, 25 * (attempt + 1))
            }
          }
          if (process.platform === "linux") {
            const directory = fs.openSync(path.dirname(STORE_PATH), "r")
            try { fs.fsyncSync(directory) } finally { fs.closeSync(directory) }
          }
        } finally { fs.rmSync(tmp, { force: true }) }
        this.revision = ""
      }
      return result
    } finally { release() }
  }

  getAll(): EngineRequest[] {
    const needsRepair = (r: EngineRequest) => r.status === "awaiting_approval" && hasRecordedApproval(r)
    if (this.read().some(needsRepair)) {
      this.change(rows => {
        const now = new Date().toISOString()
        for (const request of rows.filter(needsRepair)) {
          request.status = "in_progress"
          request.updatedAt = now
          request.statusHistory = [...(request.statusHistory ?? []), { status: "in_progress", changedBy: "System", changedAt: now, comment: "Restored to In Progress after recorded manager approval" }]
        }
      })
    }
    return this.read().map(publicRequest)
  }

  get(id: string): EngineRequest | undefined {
    const record = this.read().find(r => r.id === id)
    if (record?.status === "awaiting_approval" && hasRecordedApproval(record)) return this.getAll().find(r => r.id === id)
    return record && publicRequest(record)
  }

  upsert(input: EngineRequest): EngineRequest {
    const request = publicRequest(input)
    return this.change(rows => {
      const existing = rows.find(r => r.id === request.id)
      if (existing && existing.updatedAt > request.updatedAt) return publicRequest(existing)
      if (existing) rows[rows.indexOf(existing)] = { ...request, decisionEmailJobs: existing.decisionEmailJobs }
      else rows.push(request)
      return request
    })
  }

  transitionIfStatus(id: string, expected: readonly string[], transform: (current: EngineRequest) => EngineRequest,
    outcome?: (updated: EngineRequest) => DecisionEmail): EngineRequest | null {
    return this.change(rows => {
      const record = rows.find(r => r.id === id)
      if (!record || !expected.includes(record.status)) return null
      const updated = publicRequest(transform(publicRequest(record)))
      Object.assign(record, updated)
      if (outcome) record.decisionEmailJobs = [...(record.decisionEmailJobs ?? []), outcome(updated)]
      return updated
    }, Boolean)
  }

  decisionJobs(id: string): DecisionEmail[] {
    return structuredClone(this.read().find(r => r.id === id)?.decisionEmailJobs ?? [])
  }

  pendingDecisionRequests(): string[] {
    const now = Date.now()
    return this.read().filter(r => r.decisionEmailJobs?.some(job => {
      if (job.attemptId) return now >= (job.leaseUntil ?? 0)
      if (job.retryAt && now < Date.parse(job.retryAt)) return false
      return job.recipients.some(recipient => recipient.status === "pending" || recipient.status === "temporary")
    })).map(r => r.id)
  }

  editDecision(id: string, jobId: string, edit: (job: DecisionEmail, request: EngineRequest) => boolean) {
    return this.change(rows => {
      const record = rows.find(r => r.id === id)
      const job = record?.decisionEmailJobs?.find(j => j.id === jobId)
      return record && job && edit(job, publicRequest(record)) ? job : null
    }, Boolean)
  }

  create(input: EngineRequest): EngineRequest {
    const request = publicRequest(input)
    return this.change(rows => {
      const existing = request.clientRequestId && rows.find(r => r.clientRequestId === request.clientRequestId)
      if (existing) return publicRequest(existing)
      const createdAt = new Date()
      const year = createdAt.getFullYear()
      const month = String(createdAt.getMonth() + 1).padStart(2, "0")
      const prefix = requestIdPrefix(request)
      const pattern = new RegExp(`^${prefix}-${year}-${month}-(\\d{4})$`)
      const currentMax = [...rows.map((item) => item.id), ...requestTombstoneStore.ids()].reduce((max, id) => {
        const match = id.match(pattern)
        if (!match) return max
        const value = Number(match[1])
        return Number.isFinite(value) ? Math.max(max, value) : max
      }, 0)
      const nextSequence = currentMax + 1
      if (nextSequence > 9999) {
        throw new Error(`Request ID sequence exhausted for ${prefix}-${year}-${month}`)
      }
      const id = `${prefix}-${year}-${month}-${String(nextSequence).padStart(4, "0")}`
      const now = new Date().toISOString()
      const saved = { ...request, id, updatedAt: now }
      rows.push(saved)
      return saved
    })
  }

  importMany(requests: EngineRequest[]): EngineRequest[] {
    return this.change(rows => {
      const ids = new Set(rows.map(r => r.id))
      const incoming = requests.map(publicRequest)
      for (const r of incoming) {
        if (ids.has(r.id)) throw new Error(`Request ID ${r.id} already exists`)
        ids.add(r.id)
      }
      rows.push(...incoming)
      return incoming
    })
  }

  bulkReplace(requests: EngineRequest[]): void {
    this.change(rows => {
      const jobs = new Map(rows.map(r => [r.id, r.decisionEmailJobs]))
      rows.splice(0, rows.length)
      for (const request of requests) rows.push({ ...publicRequest(request), decisionEmailJobs: jobs.get(request.id) })
    })
  }

  remove(id: string): boolean {
    return this.change(rows => {
      const index = rows.findIndex(r => r.id === id)
      if (index < 0) return false
      rows.splice(index, 1)
      return true
    }, Boolean)
  }

  clear(): void { this.bulkReplace([]) }
}

export const requestStore = new RequestStore()
