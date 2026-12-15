import { redirect } from "next/navigation"
import { authForPasswordChange } from "@/auth"
import { Shell } from "@/components/layout/Shell"
import { canAccessPath } from "@/lib/access"

export const runtime = "nodejs"

export default async function AccountSettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await authForPasswordChange()
  if (!session?.user) redirect("/login?callbackUrl=%2Faccount%2Fsettings")
  if (!session.user.mustChangePassword && !canAccessPath("/account/settings", session.user.permissions, session.user.role)) {
    redirect("/unauthorized?from=%2Faccount%2Fsettings")
  }
  return <Shell>{children}</Shell>
}
