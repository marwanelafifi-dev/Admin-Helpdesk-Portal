const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { test, after } = require("node:test")
const Module = require("node:module")
const ts = require("typescript")
const { NextRequest } = require("next/server")

const repo = path.resolve(__dirname, "..")
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portal-boundary-test-"))
process.chdir(dataDir)
process.env.DATABASE_REAUTH_SECRET = "local-test-only-database-reauth-secret"
after(() => {
  process.chdir(repo)
  fs.rmSync(dataDir, { recursive: true, force: true })
})

Module._extensions[".ts"] = (module, filename) => {
  const source = fs.readFileSync(filename, "utf8")
  const options = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  module._compile(ts.transpileModule(source, { compilerOptions: options }).outputText, filename)
}
const requireModule = Module.prototype.require
let session
Module.prototype.require = function (id) {
  if (id === "@/auth") return { auth: async () => session }
  const resolved = id.startsWith("@/") ? path.join(repo, "src", id.slice(2)) : id
  return requireModule.call(this, resolved)
}
const source = filename => require(path.join(repo, "src", filename))

test("Company Data checks write permission for the requested company", async () => {
  const { GET, PUT } = source("app/api/company-data/route.ts")
  session = { user: { id: "operator", email: "operator@si-ware.com", permissions: ["page:admin-company-data"] } }
  const change = company => new NextRequest(`https://portal.example/api/company-data?company=${company}`, {
    method: "PUT", body: JSON.stringify({ suppliers: ["Fixture supplier"] }),
  })
  assert.equal((await PUT(change("buchi"))).status, 403)
  assert.equal((await PUT(change("siware"))).status, 200)
  const result = await GET(new NextRequest("https://portal.example/api/company-data?company=siware"))
  assert.deepEqual((await result.json()).data.suppliers, ["Fixture supplier"])
})

test("purge requires its own permission and recent reauthentication", async () => {
  const { authorizeDatabaseMaintenance } = source("lib/databasePurge.ts")
  const { DATABASE_REAUTH_COOKIE, issueDatabaseReauth } = source("lib/databaseReauth.ts")
  const user = { id: "operator", email: "operator@si-ware.com", permissions: ["purge_data"] }
  const url = "https://portal.example/api/requests"
  const plain = new NextRequest(url, { method: "DELETE" })
  assert.equal(authorizeDatabaseMaintenance(plain, user, "requests").status, 428)
  const { token } = issueDatabaseReauth(user)
  const verified = new NextRequest(url, {
    method: "DELETE", headers: { cookie: `${DATABASE_REAUTH_COOKIE}=${token}` },
  })
  assert.equal(authorizeDatabaseMaintenance(verified, { ...user, permissions: ["manage_users"] }, "requests").status, 403)
  assert.equal(authorizeDatabaseMaintenance(verified, user, "requests"), null)
})

test("delegated administrators can grant only eligible roles in their own company", () => {
  const { canAssignRole } = source("lib/accountManagement.ts")
  const delegate = { role: "Administration Team", email: "operator@si-ware.com", permissions: ["read_own", "manage_users"] }
  const basic = { name: "Requester", permissions: ["read_own"], companyId: "si_ware" }
  const privileged = { name: "Full Access", permissions: ["*"], companyId: "si_ware" }
  assert.equal(canAssignRole(delegate, basic, "si_ware"), true)
  assert.equal(canAssignRole(delegate, privileged, "si_ware"), false)
  assert.equal(canAssignRole(delegate, { ...basic, companyId: "buchi" }, "buchi"), false)
  assert.equal(canAssignRole({ ...delegate, role: "Full Access" }, privileged, "si_ware"), true)
})

test("browser notifications have account-level retention and preserve server alerts", () => {
  const { serverNotificationStore: store } = source("lib/serverNotificationStore.ts")
  const notification = (userId, id) => ({
    userId, id, type: "request_updated", title: "Fixture notification", description: "",
    createdAt: new Date().toISOString(), read: false,
  })
  store.add(notification("reviewer", "server-alert"))
  store.addFromBrowser("reviewer", [notification("reviewer", "reviewer-alert")])
  store.addFromBrowser("requester", Array.from({ length: 140 }, (_, index) => notification("requester", String(index))))
  assert.equal(store.getForUser("requester").length, 100)
  assert.deepEqual(store.getForUser("reviewer").map(item => item.id), ["reviewer-alert", "server-alert"])
})

test("comment writes respect a replaced server store", () => {
  const { commentsStore } = source("lib/commentsStore.ts")
  const comment = id => ({ id, content: "Fixture", authorId: "operator", createdAt: new Date().toISOString() })
  commentsStore.addComment("REQ-1", comment("old-comment"))
  fs.writeFileSync(path.join(dataDir, "data", "comments.json"), "{}")
  assert.deepEqual(commentsStore.getComments("REQ-1"), [])
  commentsStore.addComment("REQ-1", comment("new-comment"))
  assert.deepEqual(commentsStore.getComments("REQ-1").map(item => item.id), ["new-comment"])
})

test("request details drop denied records and discard responses from a previous session", async t => {
  const properties = ["window", "localStorage", "sessionStorage", "fetch"]
  const original = Object.fromEntries(properties.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]))
  t.after(() => {
    for (const key of properties) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key])
      else delete globalThis[key]
    }
  })
  const stored = new Map([["arp_requests", "legacy request cache"], ["arp_pending_push", "legacy pending cache"]])
  globalThis.window = new EventTarget()
  for (const key of ["localStorage", "sessionStorage"]) {
    Object.defineProperty(globalThis, key, {
      configurable: true, value: { removeItem: id => stored.delete(id) },
    })
  }

  const engine = source("services/engineService.ts")
  engine.setRequestCacheOwner("first-user")
  assert.equal(stored.size, 0)
  engine.cacheAuthorizedRequest({ id: "REQ-1", title: "Fixture" })
  globalThis.fetch = async () => new Response(null, { status: 403 })
  await assert.rejects(engine.fetchAuthorizedRequest("REQ-1"), /Access restricted/)
  assert.deepEqual(engine.getRequests(), [])

  let respond
  globalThis.fetch = () => new Promise(resolve => { respond = resolve })
  const pending = engine.fetchAuthorizedRequest("REQ-1")
  engine.setRequestCacheOwner("second-user")
  respond(Response.json({ request: { id: "REQ-1", title: "Old response" } }))
  await assert.rejects(pending, /session changed/)
  assert.deepEqual(engine.getRequests(), [])
})
