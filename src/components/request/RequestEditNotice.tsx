export function RequestEditNotice({ message }: { message?: string }) {
  return (
    <p className="rounded-lg border bg-card p-4 text-sm" role={message ? "alert" : "status"}>
      {message ?? "Loading request details…"}
    </p>
  )
}
