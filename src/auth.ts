import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { getPermissionsForRole } from "@/lib/userRoles"
import { upsertGoogleUser, findUserByEmail } from "@/lib/userStore"
import { findRoleByName } from "@/lib/rolesStore"
import { logServerAudit } from "@/lib/serverAuditLog"
import { configuredPublicBaseUrl } from "@/lib/publicBaseUrl"
import { isSessionRevoked } from "@/lib/sessionRevocation"
import { z } from "zod"

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

// Best-effort credential throttling. This is intentionally keyed by the
// normalized email and never changes the login error, so it does not reveal
// whether an account exists. Deployments with multiple instances should add
// an edge/WAF rate limit as well, because process memory is not shared.
const MAX_LOGIN_ATTEMPTS = 5
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const loginAttempts = new Map<string, { count: number; windowStartedAt: number }>()

function canAttemptLogin(email: string, now = Date.now()) {
  const attempt = loginAttempts.get(email)
  if (!attempt || now - attempt.windowStartedAt >= LOGIN_WINDOW_MS) {
    loginAttempts.delete(email)
    return true
  }
  return attempt.count < MAX_LOGIN_ATTEMPTS
}

function recordFailedLogin(email: string, now = Date.now()) {
  const attempt = loginAttempts.get(email)
  if (!attempt || now - attempt.windowStartedAt >= LOGIN_WINDOW_MS) {
    loginAttempts.set(email, { count: 1, windowStartedAt: now })
    return
  }
  attempt.count += 1
}

function clearLoginAttempts(email: string) {
  loginAttempts.delete(email)
}

const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
const googleClientId = process.env.AUTH_GOOGLE_ID ?? process.env.GOOGLE_CLIENT_ID
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET ?? process.env.GOOGLE_CLIENT_SECRET

if (!authSecret) {
  throw new Error("Missing required auth secret. Set AUTH_SECRET or NEXTAUTH_SECRET.")
}
if (authSecret.length < 32) {
  throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be at least 32 characters long.")
}

// Set ENABLE_GOOGLE_AUTH=false in .env.local to permanently disable Google login
// when the corporate network blocks Google OAuth endpoints.
const hasGoogleOAuth =
  process.env.ENABLE_GOOGLE_AUTH !== "false" &&
  !!(googleClientId && googleClientSecret)

// Try DB lookup, fall back to file store
type LookupUser = {
  id: string
  email: string
  name: string | null
  image: string | null
  role: string
  active: boolean
  passwordHash?: string | null
  mustChangePassword?: boolean
  sessionsRevokedAt?: Date | number | null
} | null

async function lookupUser(email: string): Promise<LookupUser> {
  email = email.toLowerCase()
  try {
    const { prisma } = await import("@/lib/prisma")
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true, image: true, role: true, active: true, passwordHash: true,
        mustChangePassword: true, sessionsRevokedAt: true },
    })
    if (user) return user
  } catch {
    // DB unavailable — fall through to file store
  }
  return findUserByEmail(email) ?? null
}

export const { handlers, auth: authForPasswordChange, signIn, signOut } = NextAuth({
  // Trust forwarded Host headers only when a trusted reverse proxy is in use.
  trustHost: process.env.AUTH_TRUST_HOST === "true",
  session: {
    strategy: "jwt",
    // Limit the useful lifetime of a stolen browser session to one workday.
    maxAge: 8 * 60 * 60,
    updateAge: 60 * 60,
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    ...(hasGoogleOAuth
      ? [
          Google({
            clientId: googleClientId!,
            clientSecret: googleClientSecret!,
            authorization: {
              params: {
                hd: "si-ware.com",
                prompt: "select_account",
              },
            },
          }),
        ]
      : []),
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials)
        if (!parsed.success) return null

        const email = parsed.data.email.toLowerCase()
        const credentialCheckedAtSec = Date.now() / 1000
        if (!canAttemptLogin(email)) {
          logServerAudit({
            actor: email, actorEmail: email, action: "login_rate_limited", targetId: "", targetTitle: "Portal sign-in",
            details: "Credential sign-in blocked after too many failed attempts", category: "authentication", outcome: "denied",
          })
          return null
        }
        const user = await lookupUser(email)

        if (!user || !user.active || !user.passwordHash) {
          recordFailedLogin(email)
          logServerAudit({
            actor: email, actorEmail: email, action: "login_failed", targetId: "", targetTitle: "Portal sign-in",
            details: "Credential sign-in failed", category: "authentication", outcome: "failure",
          })
          return null
        }

        const passwordMatches = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!passwordMatches) {
          recordFailedLogin(email)
          logServerAudit({
            actor: email, actorEmail: email, action: "login_failed", targetId: user.id, targetTitle: "Portal sign-in",
            details: "Credential sign-in failed", category: "authentication", outcome: "failure",
          })
          return null
        }

        clearLoginAttempts(email)

        logServerAudit({
          actor: user.name ?? email, actorEmail: user.email, action: "login_succeeded", targetId: user.id,
          targetTitle: "Portal sign-in", details: "Credential sign-in succeeded", category: "authentication", outcome: "success",
        })

        return { id: user.id, email: user.email, name: user.name, image: user.image, role: user.role,
          credentialCheckedAtSec, mustChangePassword: user.mustChangePassword }
      },
    }),
  ],
  callbacks: {
    async redirect({ url, baseUrl }) {
      const publicBase = configuredPublicBaseUrl(baseUrl)
      const internalBase = new URL(baseUrl)

      // If NextAuth redirects to the error page, send back to login instead
      if (url.includes("/api/auth/error")) return new URL("/login", publicBase).toString()

      try {
        const destination = new URL(url, internalBase)
        // Only return to this application. A relative callback resolves to
        // the tunnel's internal host, so rebuild it from the public origin.
        if (destination.origin !== internalBase.origin && destination.origin !== publicBase.origin) {
          return publicBase.toString()
        }
        return new URL(`${destination.pathname}${destination.search}${destination.hash}`, publicBase).toString()
      } catch {
        return publicBase.toString()
      }
    },
    async signIn({ user, account }) {
      if (!user.email) return false

      // For Google sign-in, only allow si-ware.com domain
      if (account?.provider === "google") {
        if (!user.email.endsWith("@si-ware.com")) {
          logServerAudit({ actor: user.email, actorEmail: user.email, action: "login_failed", targetId: "", targetTitle: "Portal sign-in", details: "Google sign-in denied: non-corporate domain", category: "authentication", outcome: "denied" })
          return "/login?error=OAuthSignin"
        }
        // Inactive users are blocked regardless of provider. Check the
        // file store (the actual source of truth for the .active flag).
        const existing = findUserByEmail(user.email)
        if (existing && existing.active === false) {
          logServerAudit({ actor: user.email, actorEmail: user.email, action: "login_failed", targetId: existing.id, targetTitle: "Portal sign-in", details: "Google sign-in denied: inactive account", category: "authentication", outcome: "denied" })
          return "/login?error=AccessDenied"
        }
        logServerAudit({ actor: user.name ?? user.email, actorEmail: user.email, action: "login_succeeded", targetId: existing?.id ?? "", targetTitle: "Portal sign-in", details: "Google sign-in succeeded", category: "authentication", outcome: "success" })
        return true
      }

      // Credentials provider — block inactive users by checking the file store.
      const existing = findUserByEmail(user.email)
      if (existing && existing.active === false) {
        logServerAudit({ actor: user.email, actorEmail: user.email, action: "login_failed", targetId: existing.id, targetTitle: "Portal sign-in", details: "Credential sign-in denied: inactive account", category: "authentication", outcome: "denied" })
        return false
      }

      return true
    },
    async jwt({ token, user, account }) {
      if (user && account?.provider === "google") {
        const stored = upsertGoogleUser(user.email!, user.name ?? user.email!.split("@")[0], user.image ?? null)
        const { getPermissionsForRole } = await import("@/lib/userRoles")
        token.userId = stored.id
        token.email = stored.email
        token.role = stored.role
        token.name = stored.name
        // image deliberately omitted — see note in refresh branch below
        token.permissions = await getPermissionsForRole(stored.role)
        token.loginProvider = "google"
        token.mustChangePassword = false
        // Stamp issue time explicitly so the force-signout check has a
        // reliable comparison value. NextAuth sets `iat` internally but
        // mixing that with our refresh path was unreliable.
        token.issuedAtSec = Date.now() / 1000
        return token
      }

      if (user) {
        const role = (user as any).role || "Requester - Si-Ware"
        const { getPermissionsForRole } = await import("@/lib/userRoles")
        token.userId = user.id
        token.email = user.email
        token.role = role
        token.name = user.name
        token.permissions = await getPermissionsForRole(role)
        token.loginProvider = "credentials"
        const stored = user.email ? findUserByEmail(user.email) : undefined
        token.mustChangePassword = user.mustChangePassword === true ||
          (stored?.provider === "credentials" && stored.mustChangePassword === true)
        token.issuedAtSec = user.credentialCheckedAtSec ?? Date.now() / 1000
        return token
      }

      // Returning null stops Auth.js from issuing a session to API handlers.
      if (!token.email || !token.userId || token.inactive === true || token.stale === true) return null
      const { readMaintenanceState } = await import("@/lib/maintenanceMode")
      const state = readMaintenanceState({ strict: true })
      const issuedAt = token.issuedAtSec ?? token.iat
      if (isSessionRevoked(issuedAt, state.sessionMinVersion)) return null
      token.issuedAtSec = issuedAt
      token.maintenance = state.maintenance

      const stored = await lookupUser(token.email)
      const legacyStored = findUserByEmail(token.email)
      const revocation = stored?.sessionsRevokedAt
      const storedCutoff = revocation instanceof Date ? revocation.getTime() / 1000 : revocation ?? 0
      if (!stored || stored.active === false || legacyStored?.active === false ||
          isSessionRevoked(issuedAt, storedCutoff) ||
          isSessionRevoked(issuedAt, legacyStored?.sessionsRevokedAt ?? 0) ||
          (token.userId !== stored.id && token.userId !== legacyStored?.id)) return null

      const current = legacyStored ?? stored
      token.role = current.role
      token.name = current.name
      token.mustChangePassword = token.loginProvider !== "google" && (stored.mustChangePassword === true ||
        (legacyStored?.provider === "credentials" && legacyStored.mustChangePassword === true))
      token.permissions = await getPermissionsForRole(current.role)

      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.userId as string
        session.user.role = (token.role as string) || "Requester - Si-Ware"
        session.user.name = (token.name as string) ?? session.user.name
        // Read the avatar from the user store on each request instead of
        // pulling it from the JWT. Keeps the cookie small even with large
        // data-URL avatars; cost is one extra file read per request.
        if (token.email) {
          const stored = findUserByEmail(token.email as string)
          session.user.image = stored?.image ?? null
        }
        session.user.permissions = await getPermissionsForRole(session.user.role)
        session.user.mustChangePassword = token.mustChangePassword === true
        session.issuedAtSec = typeof token.issuedAtSec === "number" ? token.issuedAtSec : undefined

        // Load module access control from role
        const role = findRoleByName(session.user.role)
        if (role) {
          session.user.readModules = role.readModules || []
          session.user.readAllModules = role.readAllModules || []
        }
      }
      return session
    },
  },
  events: {
    async signOut(message) {
      const token = (message as { token?: { email?: string; name?: string; userId?: string } }).token
      if (!token?.email) return
      logServerAudit({
        actor: token.name ?? token.email, actorEmail: token.email, action: "logout", targetId: token.userId ?? "",
        targetTitle: "Portal sign-out", details: "User signed out", category: "authentication", outcome: "success",
      })
    },
  },
})

/** Sessions backed by a temporary password are only authorized for setup. */
export async function auth() {
  const session = await authForPasswordChange()
  return session?.user?.mustChangePassword ? null : session
}
