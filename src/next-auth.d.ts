import "next-auth"
import type { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    issuedAtSec?: number
    user: {
      id: string
      role: string
      permissions: string[]
      mustChangePassword?: boolean
      readModules?: string[]
      readAllModules?: string[]
    } & DefaultSession["user"]
  }

  interface User {
    role?: string
    credentialCheckedAtSec?: number
    mustChangePassword?: boolean
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    userId?: string
    email?: string
    role?: string
    permissions?: string[]
    loginProvider?: "google" | "credentials"
    mustChangePassword?: boolean
    issuedAtSec?: number
  }
}
