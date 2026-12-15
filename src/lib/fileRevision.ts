import fs from "node:fs"

/** Identifies both edited JSON files and files replaced by a restore. */
export function fileRevision(path: string): string {
  const stat = fs.statSync(path, { throwIfNoEntry: false, bigint: true })
  return stat ? `${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}` : ""
}
