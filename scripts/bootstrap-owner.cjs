const fs = require("node:fs")
const path = require("node:path")
const { randomBytes, randomUUID } = require("node:crypto")
const bcrypt = require("bcryptjs")

const [input, mode = "credentials"] = process.argv.slice(2)
const email = input?.trim().toLowerCase()
if (!email || !/^[^\s@]+@si-ware\.com$/.test(email) || !["credentials", "google"].includes(mode)) {
  console.error("Usage: node scripts/bootstrap-owner.cjs <corporate-email> [credentials|google]")
  process.exit(1)
}

const dataDir = path.resolve("data")
const storePath = path.join(dataDir, "users.json")
const lockPath = path.join(dataDir, "users.json.bootstrap-lock")
const tempPath = path.join(dataDir, `users.json.${randomUUID()}.tmp`)
fs.mkdirSync(dataDir, { recursive: true })
const lock = fs.openSync(lockPath, "wx", 0o600)
try {
  if (fs.existsSync(storePath)) {
    const users = JSON.parse(fs.readFileSync(storePath, "utf8"))
    if (!Array.isArray(users) || users.length !== 0) throw new Error("Bootstrap requires an empty user store.")
  }

  const password = mode === "credentials" ? randomBytes(24).toString("base64url") : undefined
  const owner = {
    id: "USR-" + randomUUID(),
    email,
    name: email.split("@")[0],
    role: "Full Access",
    provider: mode,
    active: true,
    image: null,
    createdAt: new Date().toISOString(),
    ...(password && { passwordHash: bcrypt.hashSync(password, 12), mustChangePassword: true }),
  }
  fs.writeFileSync(tempPath, JSON.stringify([owner], null, 2) + "\n", { flag: "wx", mode: 0o600 })
  fs.renameSync(tempPath, storePath)
  console.log(`Created Full Access account for ${email}.`)
  if (password) console.log(`Temporary password (shown once): ${password}`)
} finally {
  fs.closeSync(lock)
  fs.rmSync(lockPath, { force: true })
  fs.rmSync(tempPath, { force: true })
}
