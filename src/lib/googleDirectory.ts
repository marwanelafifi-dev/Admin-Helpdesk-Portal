import crypto from "crypto"
import fs from "fs"

type ServiceAccount = { client_email: string; private_key: string; token_uri?: string }
const scopeRead = "https://www.googleapis.com/auth/admin.directory.user.readonly"
const scopeWrite = "https://www.googleapis.com/auth/admin.directory.user"
const base = "https://admin.googleapis.com/admin/directory/v1"

function account(): ServiceAccount {
  const raw = process.env.GOOGLE_SA_KEY_JSON || (process.env.GOOGLE_SA_KEY_FILE ? fs.readFileSync(process.env.GOOGLE_SA_KEY_FILE, "utf8") : "")
  if (!raw) throw new Error("Google Directory is not configured. Set GOOGLE_SA_KEY_JSON or GOOGLE_SA_KEY_FILE.")
  const parsed = JSON.parse(raw) as ServiceAccount
  if (!parsed.client_email || !parsed.private_key || !process.env.GOOGLE_ADMIN_SUBJECT) throw new Error("Google service account, private key, or GOOGLE_ADMIN_SUBJECT is missing.")
  return parsed
}
const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url")
async function token(write = false) {
  const key = account(); const now = Math.floor(Date.now() / 1000); const header = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64(JSON.stringify({ iss: key.client_email, sub: process.env.GOOGLE_ADMIN_SUBJECT, scope: write ? `${scopeRead} ${scopeWrite}` : scopeRead, aud: key.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }))
  const signer = crypto.createSign("RSA-SHA256"); signer.update(`${header}.${payload}`); const assertion = `${header}.${payload}.${signer.sign(key.private_key).toString("base64url")}`
  const response = await fetch(key.token_uri || "https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }) })
  if (!response.ok) throw new Error(`Google token request failed: ${await response.text()}`)
  return (await response.json() as { access_token: string }).access_token
}
async function directory(path: string, init: RequestInit = {}, write = false) {
  const response = await fetch(`${base}${path}`, { ...init, headers: { Authorization: `Bearer ${await token(write)}`, "Content-Type": "application/json", ...(init.headers ?? {}) } })
  if (!response.ok) throw new Error(`Google Directory request failed: ${response.status} ${await response.text()}`)
  return response.json()
}
export async function listDirectoryUsers() {
  const users: any[] = []; let pageToken: string | undefined
  do { const query = new URLSearchParams({ customer: process.env.GOOGLE_CUSTOMER_ID || "my_customer", projection: "full", maxResults: "500", ...(pageToken ? { pageToken } : {}) }); const page = await directory(`/users?${query}`); users.push(...(page.users ?? [])); pageToken = page.nextPageToken } while (pageToken)
  return users
}
export async function updateDirectoryOrganizationInfo(email: string, changes: Record<string, unknown>) {
  if (process.env.GOOGLE_WRITEBACK_ENABLED !== "true") throw new Error("Google write-back is disabled.")
  const schema = process.env.GOOGLE_SCHEMA_NAME || "Organization_Info"
  const path = `/users/${encodeURIComponent(email)}`
  const readPath = `${path}?projection=custom&customFieldMask=${encodeURIComponent(schema)}`
  let failureMessage = "The portal could not read the employee’s Google Directory record. Check Directory access and retry."
  try {
    const current = await directory(readPath)
    const customSchemas = { ...(current.customSchemas ?? {}), [schema]: { ...(current.customSchemas?.[schema] ?? {}), ...changes } }
    failureMessage = "The portal could not write the renewal date to Google Directory. Check write access and the configured renewal field, then retry."
    await directory(path, { method: "PATCH", body: JSON.stringify({ customSchemas }) }, true)
    failureMessage = "The portal could not read back the renewal date from Google Directory. The date may already be saved in Google. Retry to confirm it."
    return await directory(readPath)
  } catch {
    throw new Error(failureMessage)
  }
}
