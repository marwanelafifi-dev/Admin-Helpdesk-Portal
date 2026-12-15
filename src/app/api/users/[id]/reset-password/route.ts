import { NextRequest, NextResponse } from "next/server"
import { authForPasswordChange } from "@/auth"
import bcrypt from "bcryptjs"
import { findUserByEmail, findUserById, updateUser } from "@/lib/userStore"
import { logServerAudit } from "@/lib/serverAuditLog"
import { isPlatformOwner } from "@/lib/accountManagement"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await authForPasswordChange()

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = (await params).id
    const isOwnPasswordChange = session.user.id === userId

    // Only allow users to change their own password (or Full Access admins)
    if (!isOwnPasswordChange && (session.user.mustChangePassword || !isPlatformOwner(session.user.role))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const { password, currentPassword } = await request.json().catch(() => ({})) ?? {}

    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters and at most 72 UTF-8 bytes" },
        { status: 400 }
      )
    }

    // Local development can use database-backed accounts while the legacy
    // user store still holds first-login state. Resolve both stores so a
    // database session is not incorrectly reported as an unknown user.
    let dbUser: {
      id: string
      email: string
      name: string | null
      passwordHash: string | null
      googleId: string | null
    } | null = null

    const localUser = findUserById(userId)
    if (process.env.DATABASE_URL) {
      const { prisma } = await import("@/lib/prisma")
      dbUser = await prisma.user.findFirst({
        where: { OR: [{ id: userId }, ...(localUser ? [{ email: localUser.email }] : [])] },
        select: {
          id: true,
          email: true,
          name: true,
          passwordHash: true,
          googleId: true,
        },
      })
    }

    const fileUser = localUser ?? (dbUser ? findUserByEmail(dbUser.email) : undefined)
    const user = dbUser
      ? {
          id: dbUser.id,
          email: dbUser.email,
          name: dbUser.name,
          passwordHash: dbUser.passwordHash ?? undefined,
          provider: dbUser.googleId ? "google" : "credentials",
        }
      : fileUser
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    if (user.provider === "google" || fileUser?.provider === "google") {
      return NextResponse.json({ error: "Cannot set a password for Google accounts" }, { status: 400 })
    }

    // When changing own password, verify current password first
    // Admin (Full Access) resetting another user's password skips this check
    if (isOwnPasswordChange) {
      if (typeof currentPassword !== "string" || !currentPassword) {
        return NextResponse.json({ error: "Current password is required" }, { status: 400 })
      }
      if (!user.passwordHash) {
        return NextResponse.json({ error: "No password set for this account" }, { status: 400 })
      }
      const currentMatches = await bcrypt.compare(currentPassword, user.passwordHash)
      if (!currentMatches) {
        return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 })
      }
    }

    const isAdminReset = session.user.id !== userId
    if (user.passwordHash && await bcrypt.compare(password, user.passwordHash)) {
      return NextResponse.json({ error: "Choose a password different from the current password" }, { status: 400 })
    }
    const passwordHash = await bcrypt.hash(password, 12)
    const revokedAt = new Date()

    // Recheck the local snapshot after hashing in case another request already
    // changed the account or password.
    if (fileUser) {
      const latest = findUserById(fileUser.id)
      if (!latest || latest.email !== fileUser.email || latest.passwordHash !== fileUser.passwordHash ||
          (isOwnPasswordChange && !latest.active)) {
        return NextResponse.json({ error: "The account changed. Sign in again and retry." }, { status: 409 })
      }
    }

    if (dbUser) {
      const { prisma } = await import("@/lib/prisma")
      const updated = await prisma.user.updateMany({
        where: { id: dbUser.id, passwordHash: dbUser.passwordHash, ...(isOwnPasswordChange && { active: true }) },
        data: { passwordHash, sessionsRevokedAt: revokedAt, mustChangePassword: isAdminReset },
      })
      if (!updated.count) return NextResponse.json({ error: "The account changed. Sign in again and retry." }, { status: 409 })
    }

    // Keep the local first-login flag synchronized when the account exists
    // in both stores. This is what clears the forced-password-change screen.
    if (fileUser) {
      updateUser(fileUser.id, {
        passwordHash,
        sessionsRevokedAt: revokedAt.getTime() / 1000,
        // Self-service completes first-login setup; an admin reset creates a
        // new temporary password and requires another change.
        mustChangePassword: isAdminReset,
      })
    }
    const displayName = user.name || user.email
    logServerAudit({
      actor: session.user.name ?? session.user.email ?? "Unknown",
      actorEmail: session.user.email ?? "",
      action: "user_password_reset",
      targetId: user.email,
      targetTitle: displayName,
      details: isAdminReset
        ? `Admin reset the password for ${displayName}`
        : `${displayName} changed their own password`,
      category: "user",
    })

    return NextResponse.json({ success: true, message: "Password updated successfully" })
  } catch (error) {
    console.error("Password reset error:", error)
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500 }
    )
  }
}
