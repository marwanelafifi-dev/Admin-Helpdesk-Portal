const previewTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp", "text/plain"])

export function attachmentResponseHeaders(name: unknown, mime: unknown, forceDownload = false) {
  const type = typeof mime === "string" ? mime.trim().toLowerCase() : ""
  const safePreview = previewTypes.has(type)
  const fileName = (typeof name === "string" && name.replace(/[\uD800-\uDFFF]/gu, "_")) || "attachment"
  return {
    "Content-Type": safePreview ? type : "application/octet-stream",
    "Content-Disposition": `${safePreview && !forceDownload ? "inline" : "attachment"}; filename="${encodeURIComponent(fileName)}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  }
}
