"use client"

import { FileDropArea } from "@/components/ui/FileDropArea"
import { useEffect, useMemo, useRef, useState } from "react"
import { Search, MoreHorizontal, UserPlus, FileUp, Download } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { SearchableSelect } from "@/components/ui/SearchableSelect"
import { getList } from "@/lib/companyDataStore"
import { fmtDateTime } from "@/lib/utils"
import { roleToFunctionId, type FunctionId } from "@/lib/functionRegistry"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent } from "@/components/ui/dialog"

type PlatformUser = {
  id: string
  email: string
  name: string | null
  role: string
  department: string | null
  active: boolean
  createdAt: string
  provider?: string
  image?: string | null
  defaultAssignee?: boolean
  companyId?: "si_ware" | "buchi" | null
  companyName?: string
  mustChangePassword?: boolean
}

type RoleOption = {
  value: string
  label: string
  description?: string | null
}

const fallbackRoles: RoleOption[] = [
  { value: "Full Access", label: "Full Access" },
  { value: "Administration Team", label: "Administration Team" },
  { value: "People Team", label: "People Team" },
  { value: "Requester - Si-Ware", label: "Requester - Si-Ware" },
  { value: "Requester - BUCHI", label: "Requester - BUCHI" },
  { value: "Manager - BUCHI", label: "Manager - BUCHI" },
]

function roleColorClass(user: PlatformUser): string {
  if (user.role === "Full Access") return "bg-yellow-100 text-yellow-800"
  if (user.companyId === "buchi" || user.role.toLowerCase().includes("buchi")) {
    return "bg-green-100 text-green-800"
  }
  return "bg-blue-100 text-blue-800"
}

function roleLabel(role: string, roles: RoleOption[]) {
  return roles.find((item) => item.value === role)?.label ?? role
}

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}


function getDefaultRoleValue(roles: RoleOption[]) {
  const requester = roles.find((role) => role.value === "Requester - Si-Ware")
  if (requester) {
    return requester.value
  }

  const safeRole = roles.find((role) => !["Full Access", "Administration Team"].includes(role.value))
  return safeRole?.value ?? roles[0]?.value ?? "Requester - Si-Ware"
}

const ASSIGNEE_FUNCTION_LABELS: Record<FunctionId, string> = {
  admin: "Administration Team",
  hr: "People Team",
  finance: "Finance Team",
}

export default function AdminUsersPage() {
  const [search, setSearch] = useState("")
  const [companyFilter, setCompanyFilter] = useState<"all" | "si_ware" | "buchi">("all")
  const [sessionView, setSessionView] = useState<"all" | "online_first" | "offline_first" | "online_only" | "offline_only">("all")
  const [users, setUsers] = useState<PlatformUser[]>([])
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [roles, setRoles] = useState<RoleOption[]>(fallbackRoles)
  const [showCreateUser, setShowCreateUser] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState("")
  const [importing, setImporting] = useState(false)
  const [importMessage, setImportMessage] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)
  const [editingUser, setEditingUser] = useState<PlatformUser | null>(null)
  const [showEditDialog, setShowEditDialog] = useState(false)
  // Tracks the function-specific "Default Assignee" checkbox in Edit User.
  const [editDefaultAssignee, setEditDefaultAssignee] = useState(false)
  const [editMustChangePassword, setEditMustChangePassword] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateError, setUpdateError] = useState("")
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "Requester - Si-Ware",
    department: "",
    company: "si_ware" as "si_ware" | "buchi",
  })
  const [departments, setDepartments] = useState<string[]>([])
  useEffect(() => { setDepartments(getList("departments")) }, [])

  const loadUsers = async () => {
    setLoading(true)
    setLoadError("")

    const [usersRes, onlineRes] = await Promise.all([
      fetch("/api/users", { credentials: "include" }),
      fetch("/api/session/heartbeat", { credentials: "include" }),
    ])

    if (!usersRes.ok) {
      setLoadError(usersRes.status === 403 ? "You do not have access to manage users." : "Users could not be loaded.")
      setLoading(false)
      return
    }

    const data = await usersRes.json()
    setUsers(data.users ?? [])

    if (onlineRes.ok) {
      const onlineData = await onlineRes.json()
      const ids = new Set<string>(
        (onlineData.online ?? []).flatMap((s: { userId: string; email: string }) => [s.userId, s.email])
      )
      setOnlineIds(ids)
    }

    setLoading(false)
  }

  const loadRoles = async () => {
    const response = await fetch("/api/roles/options", { credentials: "include" })

    if (!response.ok) {
      setRoles(fallbackRoles)
      return
    }

    const data = await response.json()
    const nextRoles = data.roles?.length ? data.roles : fallbackRoles
    setRoles(nextRoles)
    setForm((current) =>
      nextRoles.some((role: RoleOption) => role.value === current.role)
        ? current
        : { ...current, role: getDefaultRoleValue(nextRoles) }
    )
  }

  useEffect(() => {
    loadUsers()
    loadRoles()
  }, [])

  useEffect(() => {
    const refreshOnlineUsers = async () => {
      try {
        const response = await fetch("/api/session/heartbeat", { credentials: "include" })
        if (!response.ok) return
        const data = await response.json()
        setOnlineIds(new Set<string>(
          (data.online ?? []).flatMap((session: { userId: string; email: string }) => [session.userId, session.email])
        ))
      } catch {
        // Presence refresh is best-effort; keep the last known state on failure.
      }
    }

    const interval = window.setInterval(refreshOnlineUsers, 30_000)
    const handleFocus = () => void refreshOnlineUsers()
    window.addEventListener("focus", handleFocus)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener("focus", handleFocus)
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    const matches = users.filter((user) => {
      if (companyFilter !== "all" && user.companyId !== companyFilter) return false
      const isOnline = onlineIds.has(user.id) || onlineIds.has(user.email)
      if (sessionView === "online_only" && !isOnline) return false
      if (sessionView === "offline_only" && isOnline) return false
      const name = user.name ?? ""
      return (
        name.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q) ||
        roleLabel(user.role, roles).toLowerCase().includes(q)
      )
    })

    if (sessionView === "online_first" || sessionView === "offline_first") {
      return [...matches].sort((a, b) => {
        const aOnline = onlineIds.has(a.id) || onlineIds.has(a.email)
        const bOnline = onlineIds.has(b.id) || onlineIds.has(b.email)
        if (aOnline !== bOnline) {
          return sessionView === "online_first"
            ? Number(bOnline) - Number(aOnline)
            : Number(aOnline) - Number(bOnline)
        }
        return (a.name ?? a.email).localeCompare(b.name ?? b.email)
      })
    }

    return matches
  }, [search, companyFilter, sessionView, users, roles, onlineIds])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    setCreateError("")

    const response = await fetch("/api/users", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })

    const data = await response.json()
    setCreating(false)

    if (!response.ok) {
      setCreateError(data.error ?? "User could not be created.")
      return
    }

    setUsers((current) => [data.user, ...current])
    setForm({
      name: "",
      email: "",
      password: "",
      role: getDefaultRoleValue(roles),
      department: "",
      company: "si_ware",
    })
    setShowCreateUser(false)
  }

  const parseCsvLine = (line: string) => {
    const values: string[] = []
    let value = ""
    let quoted = false
    for (let i = 0; i < line.length; i++) {
      const char = line[i]
      if (char === '"') {
        if (quoted && line[i + 1] === '"') { value += '"'; i++ }
        else quoted = !quoted
      } else if (char === "," && !quoted) {
        values.push(value.trim()); value = ""
      } else value += char
    }
    values.push(value.trim())
    return values
  }

  const downloadCsvTemplate = () => {
    const content = "name,email,password,department,company,role,require_password_change\nBUCHI User,user@buchi.com,ChangeMe123!,Sales,BUCHI,Requester - BUCHI,TRUE\nSi-Ware User,user@si-ware.com,ChangeMe123!,Engineering,Si-Ware Systems,Requester - Si-Ware,FALSE\n"
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }))
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "local-users-template.csv"
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const handleCsvImport = async (file?: File) => {
    if (!file) return
    setImporting(true)
    setImportMessage(null)
    try {
      const lines = (await file.text()).replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim())
      if (lines.length < 2) throw new Error("CSV must contain a header and at least one user row.")
      const headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase())
      const required = ["name", "email", "password", "company", "role"]
      const missing = required.filter((header) => !headers.includes(header))
      if (missing.length) throw new Error(`Missing CSV column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`)

      const importedUsers = lines.slice(1).map((line) => {
        const values = parseCsvLine(line)
        const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))
        const hasPasswordChangeColumn = headers.includes("require_password_change")
        const rawPasswordChange = row.require_password_change?.trim().toLowerCase() ?? ""
        const trueValues = ["true", "yes", "1", "x", "checked"]
        const falseValues = ["false", "no", "0", "", "unchecked"]
        if (hasPasswordChangeColumn && !trueValues.includes(rawPasswordChange) && !falseValues.includes(rawPasswordChange)) {
          throw new Error(`Invalid require_password_change value for ${row.email || "a user"}. Use TRUE or FALSE.`)
        }
        const normalizedCompany = row.company?.trim().toLowerCase() ?? ""
        const company = normalizedCompany === "buchi"
          ? "BUCHI"
          : ["si-ware systems", "si-ware", "siware"].includes(normalizedCompany)
            ? "Si-Ware Systems"
            : null
        if (!company) {
          throw new Error(`Invalid company for ${row.email || "a user"}. Use Si-Ware Systems or BUCHI.`)
        }
        return {
          name: row.name,
          email: row.email,
          password: row.password,
          department: row.department || undefined,
          company,
          role: row.role?.trim(),
          requirePasswordChange: hasPasswordChangeColumn ? trueValues.includes(rawPasswordChange) : true,
        }
      })

      const response = await fetch("/api/users/import", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ users: importedUsers }),
      })
      const data = await response.json()
      if (!response.ok) {
        const issue = data.issues?.[0]
        throw new Error(issue ? `Row ${issue.row}: ${issue.message}` : (data.error ?? "CSV import failed"))
      }
      setImportMessage({
        type: "success",
        text: `Imported ${data.imported} local user${data.imported === 1 ? "" : "s"}.${data.welcomeEmailsFailed ? ` ${data.welcomeEmailsFailed} welcome email(s) failed.` : ""}`,
      })
      await loadUsers()
    } catch (error) {
      setImportMessage({ type: "error", text: error instanceof Error ? error.message : "CSV import failed" })
    } finally {
      setImporting(false)
      if (csvInputRef.current) csvInputRef.current.value = ""
    }
  }

  const resetCreateForm = () => {
    setForm({
      name: "",
      email: "",
      password: "",
      role: getDefaultRoleValue(roles),
      department: "",
      company: "si_ware",
    })
  }

  const handleEditUser = (user: PlatformUser) => {
    setEditingUser(user)
    setForm({
      name: user.name || "",
      email: user.email,
      password: "",
      role: user.role,
      department: user.department || "",
      company: user.companyId === "buchi" ? "buchi" : "si_ware",
    })
    setEditDefaultAssignee(Boolean((user as any).defaultAssignee))
    setEditMustChangePassword(Boolean(user.mustChangePassword))
    setUpdateError("")
    setShowEditDialog(true)
  }

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return

    setUpdating(true)
    setUpdateError("")

    const payload: Record<string, any> = {}
    if (form.name) payload.name = form.name
    if (form.email) payload.email = form.email
    if (form.password) payload.password = form.password
    if (form.role) payload.role = form.role
    if (form.department !== undefined) payload.department = form.department
    if (editingUser.provider === "credentials") payload.mustChangePassword = editMustChangePassword

    const response = await fetch(`/api/users/${editingUser.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    const data = await response.json()
    setUpdating(false)

    if (!response.ok) {
      setUpdateError(data.error ?? "User could not be updated.")
      return
    }

    setUsers((current) =>
      current.map((u) => (u.id === editingUser.id ? data.user : u))
    )

    // Persist the Default Assignee flag independently for this support
    // function; the other functions keep their selected defaults.
    const selectedFunction = roleToFunctionId(form.role)
    const previousFunction = roleToFunctionId(editingUser.role)
    if (selectedFunction) {
      const wasDefault = Boolean((editingUser as any).defaultAssignee)
      const functionChanged = selectedFunction !== previousFunction
      const shouldUpdateDefault = editDefaultAssignee
        ? (functionChanged || !wasDefault)
        : (!functionChanged && wasDefault)
      if (shouldUpdateDefault) {
        try {
          const defaultResponse = await fetch("/api/users/default-assignee", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: editDefaultAssignee ? editingUser.id : null, functionId: selectedFunction }),
          })
          if (!defaultResponse.ok) {
            const defaultData = await defaultResponse.json().catch(() => ({}))
            setUpdateError(defaultData.error ?? "Default assignee could not be updated.")
            return
          }
          // Mirror the flip locally so the UI reflects who holds the flag now.
          setUsers((current) => current.map((u) => ({
            ...u,
            defaultAssignee: roleToFunctionId(u.role) === selectedFunction
              ? (editDefaultAssignee ? u.id === editingUser.id : false)
              : u.defaultAssignee,
          })))
        } catch {
          setUpdateError("Default assignee could not be updated.")
          return
        }
      }
    }

    setShowEditDialog(false)
    setEditingUser(null)
    setForm({ name: "", email: "", password: "", role: "Requester - Si-Ware", department: "", company: "si_ware" })
    setEditDefaultAssignee(false)
  }

  const handleChangeRole = async (userId: string, newRole: string) => {
    const user = users.find((u) => u.id === userId)
    if (!user) return

    const response = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: newRole }),
    })

    const data = await response.json()
    if (response.ok) {
      setUsers((current) =>
        current.map((u) => (u.id === userId ? data.user : u))
      )
    }
  }

  const handleDeactivateUser = async (userId: string) => {
    const user = users.find((u) => u.id === userId)
    if (!user) return

    const response = await fetch(`/api/users/${userId}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !user.active }),
    })

    const data = await response.json()
    if (response.ok) {
      setUsers((current) =>
        current.map((u) => (u.id === userId ? data.user : u))
      )
    }
  }

  const handleDeleteUser = async (userId: string) => {
    if (!confirm("Are you sure you want to delete this user? This action cannot be undone.")) {
      return
    }

    const response = await fetch(`/api/users/${userId}`, {
      method: "DELETE",
      credentials: "include",
    })

    if (response.ok) {
      setUsers((current) => current.filter((u) => u.id !== userId))
    }
  }

  const handleResetPassword = async (userId: string) => {
    const user = users.find((u) => u.id === userId)
    if (!user) return

    const newPassword = prompt("Enter a new temporary password (minimum 8 characters):")
    if (!newPassword || newPassword.length < 8) {
      alert("Password must be at least 8 characters.")
      return
    }

    const response = await fetch(`/api/users/${userId}/reset-password`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword }),
    })

    const data = await response.json()
    if (response.ok) {
      alert(`Password has been reset successfully. New password: ${newPassword}`)
    } else {
      alert(`Failed to reset password: ${data.error || "Unknown error"}`)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Users</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Manage platform users and their access
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={downloadCsvTemplate}>
            <Download className="h-4 w-4 mr-2" />
            CSV Template
          </Button>
          <FileDropArea disabled={importing}>
            <input ref={csvInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void handleCsvImport(event.target.files?.[0])} />
            <Button variant="outline" disabled={importing} onClick={() => csvInputRef.current?.click()}>
              <FileUp className="h-4 w-4 mr-2" />
              {importing ? "Importing..." : "Import CSV"}
            </Button>
          </FileDropArea>
          <Button
            onClick={async () => {
              await loadRoles()
              resetCreateForm()
              setShowCreateUser(true)
            }}
          >
            <UserPlus className="h-4 w-4 mr-2" />
            Add User
          </Button>
        </div>
      </div>

      {importMessage && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${importMessage.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"}`}>
          {importMessage.text}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: "Total Users", value: users.length },
          { label: "Active", value: users.filter((u) => u.active).length },
          { label: "Inactive", value: users.filter((u) => !u.active).length },
          { label: "Online Now", value: users.filter((u) => onlineIds.has(u.id) || onlineIds.has(u.email)).length, online: true },
          { label: "Offline", value: users.filter((u) => !onlineIds.has(u.id) && !onlineIds.has(u.email)).length, offline: true },
        ].map((s) => (
          <Card key={s.label} className={(s as any).online ? "border-emerald-200 bg-emerald-50/40" : (s as any).offline ? "border-gray-200 bg-gray-50/40" : ""}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                {(s as any).online && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                )}
                {(s as any).offline && (
                  <span className="h-2 w-2 rounded-full bg-gray-400 inline-flex flex-shrink-0" />
                )}
                {s.label}
              </p>
              <p className={`text-2xl font-bold mt-0.5 ${(s as any).online ? "text-emerald-600" : (s as any).offline ? "text-gray-500" : ""}`}>{s.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">
            All Users{" "}
            <span className="text-muted-foreground font-normal text-sm">({filtered.length})</span>
          </CardTitle>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={companyFilter} onValueChange={(value) => setCompanyFilter(value as "all" | "si_ware" | "buchi")}>
              <SelectTrigger className="w-full sm:w-[210px]">
                <SelectValue placeholder="Filter by company" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Companies</SelectItem>
                <SelectItem value="si_ware">Si-Ware Systems</SelectItem>
                <SelectItem value="buchi">BUCHI</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sessionView} onValueChange={(value) => setSessionView(value as typeof sessionView)}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Sort by session" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sessions</SelectItem>
                <SelectItem value="online_first">Online First</SelectItem>
                <SelectItem value="offline_first">Offline First</SelectItem>
                <SelectItem value="online_only">Online Only</SelectItem>
                <SelectItem value="offline_only">Offline Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loadError ? (
            <div className="p-6 text-sm text-destructive">{loadError}</div>
          ) : loading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading users...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50">
                  <TableHead>User</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Auth Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Session</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((user) => {
                  const displayName = user.name ?? user.email
                  return (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            {user.image && <AvatarImage src={user.image} alt={displayName} />}
                            <AvatarFallback className="bg-blue-100 text-blue-700 text-xs font-semibold">
                              {getInitials(displayName)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="text-sm font-medium">{displayName}</p>
                            <p className="text-xs text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          user.companyId === "buchi"
                            ? "bg-green-100 text-green-800"
                            : "bg-blue-100 text-blue-800"
                        }`}>
                          {user.companyName ?? "Unclassified"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            roleColorClass(user)
                          }`}
                        >
                          {roleLabel(user.role, roles)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            user.provider === "google" || user.provider === "oauth"
                              ? "bg-yellow-100 text-yellow-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {user.provider === "google" || user.provider === "oauth" ? "Google" : "Local"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            user.active ? "text-green-600" : "text-gray-400"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              user.active ? "bg-green-500" : "bg-gray-300"
                            }`}
                          />
                          {user.active ? "Active" : "Inactive"}
                        </span>
                      </TableCell>
                      <TableCell>
                        {onlineIds.has(user.id) || onlineIds.has(user.email) ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                            <span className="relative flex h-2 w-2">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                            </span>
                            Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400">
                            <span className="h-2 w-2 rounded-full bg-gray-300 inline-flex flex-shrink-0" />
                            Offline
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {fmtDateTime(user.createdAt)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEditUser(user)}>
                              Edit user
                            </DropdownMenuItem>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <DropdownMenuItem
                                  onSelect={(e) => e.preventDefault()}
                                  className="flex justify-between"
                                >
                                  Change role
                                  <span className="ml-2">›</span>
                                </DropdownMenuItem>
                              </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" side="right">
                              {roles.map((role) => (
                                <DropdownMenuItem
                                  key={role.value}
                                  onClick={() => handleChangeRole(user.id, role.value)}
                                    className={user.role === role.value ? "bg-blue-50" : ""}
                                  >
                                    {role.label}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                            {(!user.provider || user.provider === "local" || user.provider === "credentials") && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => handleResetPassword(user.id)}
                                  className="text-blue-600 focus:text-blue-600"
                                >
                                  Reset password
                                </DropdownMenuItem>
                              </>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleDeactivateUser(user.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              {user.active ? "Deactivate" : "Activate"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDeleteUser(user.id)}
                              className="text-destructive focus:text-destructive"
                            >
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {showCreateUser && (
        <Dialog open={showCreateUser} onOpenChange={(open) => {
          if (!open) {
            setShowCreateUser(false)
            resetCreateForm()
          }
        }}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-xl overflow-y-auto rounded-xl p-0">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold">Add local user</h2>
                <p className="text-sm text-muted-foreground">Create an email and password account.</p>
              </div>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    value={form.name}
                    onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Department</Label>
                  <SearchableSelect
                    value={form.department}
                    onChange={(v) => setForm((current) => ({ ...current, department: v }))}
                    options={departments}
                    placeholder="Select department"
                    allowClear
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Company</Label>
                  <Select value={form.company} onValueChange={(value: "si_ware" | "buchi") => setForm((current) => ({
                    ...current,
                    company: value,
                    role: current.role.startsWith("Requester - ") ? (value === "buchi" ? "Requester - BUCHI" : "Requester - Si-Ware") : current.role,
                  }))}>
                    <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="si_ware">Si-Ware Systems</SelectItem>
                      <SelectItem value="buchi">BUCHI</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select value={form.role} onValueChange={(value) => setForm((current) => ({ ...current, role: value }))}>
                    <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => <SelectItem key={role.value} value={role.value}>{role.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="new-user-email">Email</Label>
                <Input
                  id="new-user-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="new-user-password">Password</Label>
                <Input
                  id="new-user-password"
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) =>
                    setForm((current) => ({ ...current, password: e.target.value }))
                  }
                  required
                />
              </div>
              <p className="text-xs text-muted-foreground">The selected Company and Role determine the user&apos;s portal access. The email domain must be Si-Ware or BUCHI.</p>

              {createError && <p className="text-sm text-destructive">{createError}</p>}

              <div className="flex justify-end gap-2 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowCreateUser(false)
                    resetCreateForm()
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? "Creating..." : "Create User"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {showEditDialog && editingUser && (
        <Dialog open={showEditDialog} onOpenChange={(open) => {
          if (!open) {
            setShowEditDialog(false)
            setEditingUser(null)
          }
        }}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto p-0">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold">Edit user</h2>
                <p className="text-sm text-muted-foreground">Update user details and permissions.</p>
              </div>
            </div>

            <form onSubmit={handleUpdateUser} className="space-y-4 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="edit-name">Name</Label>
                  <Input
                    id="edit-name"
                    value={form.name}
                    onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label>Department</Label>
                  <SearchableSelect
                    value={form.department}
                    onChange={(v) => setForm((current) => ({ ...current, department: v }))}
                    options={departments}
                    placeholder="Select department"
                    allowClear
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((current) => ({ ...current, email: e.target.value }))}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="edit-password">Password (leave blank to keep current)</Label>
                  <Input
                    id="edit-password"
                    type="password"
                    minLength={8}
                    value={form.password}
                    onChange={(e) =>
                      setForm((current) => ({ ...current, password: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Role</Label>
                  <Select
                    value={form.role}
                    onValueChange={(role) => {
                      if (roleToFunctionId(role) !== roleToFunctionId(form.role)) {
                        setEditDefaultAssignee(false)
                      }
                      setForm((current) => ({ ...current, role }))
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.value} value={role.value}>
                          {role.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {editingUser.provider === "credentials" && (
                <div className="rounded-md border border-amber-200 bg-amber-50/50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/20">
                  <label className="flex cursor-pointer select-none items-start gap-3">
                    <input
                      type="checkbox"
                      checked={editMustChangePassword}
                      onChange={(e) => setEditMustChangePassword(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span className="text-sm">
                      <span className="font-medium text-amber-900 dark:text-amber-200">Require password change on next login</span>
                      <span className="block text-xs text-amber-700/80 dark:text-amber-300/80">
                        Clear this option to let the user continue using their current password.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {/* One independent default assignee for each support function. */}
              {roleToFunctionId(form.role) && (
                <div className="rounded-md border border-blue-200 bg-blue-50/50 dark:bg-blue-950/20 dark:border-blue-900 px-4 py-3 space-y-1">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editDefaultAssignee}
                      onChange={(e) => setEditDefaultAssignee(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm">
                      <span className="font-medium text-blue-900 dark:text-blue-200">Set as default assignee</span>
                      <span className="block text-xs text-blue-700/80 dark:text-blue-300/80">
                        New requests owned by {ASSIGNEE_FUNCTION_LABELS[roleToFunctionId(form.role)!]} will be automatically assigned to this user.
                        Only one member of this function can hold this at a time.
                      </span>
                    </span>
                  </label>
                </div>
              )}

              {updateError && <p className="text-sm text-destructive">{updateError}</p>}

              <div className="flex justify-end gap-2 border-t pt-4">
                <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={updating}>
                  {updating ? "Updating..." : "Update User"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
