import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { readUsers } from "@/lib/userStore"
import { roleToFunctionId } from "@/lib/functionRegistry"

export const runtime = "nodejs"

// Returns only Administration Team users. These are the people who get
// notified by email when a new request is submitted. Full Access is
// deliberately excluded — it's a super-admin role, not a working queue.
export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  try {
    const users = readUsers()
      .filter((u) => u.active && roleToFunctionId(u.role) === "admin")
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        image: u.image ?? null,
        role: u.role,
        defaultAssignee: u.defaultAssignee ?? false,
      }))

    return NextResponse.json({ data: users })
  } catch {
    return NextResponse.json({ data: [] })
  }
}
