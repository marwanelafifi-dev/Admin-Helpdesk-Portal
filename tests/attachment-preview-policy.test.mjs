import { test } from "node:test"
import assert from "node:assert/strict"
import { attachmentResponseHeaders } from "../src/lib/attachmentResponse.ts"

test("attachment previews allow only the intended document and image media types", () => {
  for (const mime of ["application/pdf", "image/jpeg", "image/png", "image/gif", "image/webp", "text/plain"]) {
    const preview = attachmentResponseHeaders("file", mime)
    assert.equal(preview["Content-Type"], mime)
    assert.match(preview["Content-Disposition"], /^inline;/)
    assert.match(attachmentResponseHeaders("file", mime, true)["Content-Disposition"], /^attachment;/)
  }
})

test("active, unrecognized, and malformed attachment media types download as octet streams", () => {
  for (const mime of ["text/html", "image/svg+xml", "application/xhtml+xml", "text/plain; charset=utf-8", undefined, {}]) {
    const headers = attachmentResponseHeaders("file", mime)
    assert.equal(headers["Content-Type"], "application/octet-stream")
    assert.match(headers["Content-Disposition"], /^attachment;/)
    assert.equal(headers["X-Content-Type-Options"], "nosniff")
    assert.equal(headers["Cache-Control"], "private, no-store")
  }
})
