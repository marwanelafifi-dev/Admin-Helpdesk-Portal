import type { Root } from "mdast"
import type { Node, Parent } from "unist"

export type MarkdownAction = "bold" | "italic" | "heading" | "bullets" | "numbered" | "link" | "divider"

export function applyMarkdownAction(value: string, start: number, end: number, action: MarkdownAction) {
  const selection = value.slice(start, end)
  let before = value.slice(0, start)
  let after = value.slice(end)
  let text = selection.trim()
  let selectionStart: number
  let selectionEnd: number

  if (action === "bold" || action === "italic" || action === "link") {
    const leading = selection.match(/^\s*/)?.[0] ?? ""
    const trailing = selection.slice(leading.length).match(/\s*$/)?.[0] ?? ""
    before += leading
    after = trailing + after
    const marker = action === "bold" ? "**" : "*"
    const prefix = action === "link" ? "[" : marker
    const suffix = action === "link" ? "](url)" : marker
    text ||= action === "link" ? "link text" : action === "bold" ? "bold text" : "italic text"
    selectionStart = before.length + prefix.length
    selectionEnd = selectionStart + text.length
    if (action === "link" && selection.trim()) {
      selectionStart = selectionEnd + 2
      selectionEnd = selectionStart + 3
    }
    return { value: before + prefix + text + suffix + after, selectionStart, selectionEnd }
  }

  // Blank lines keep a block separate from the surrounding paragraphs.
  if (before && !before.endsWith("\n\n")) before += before.endsWith("\n") ? "\n" : "\n\n"
  if (after && !after.startsWith("\n\n")) after = (after.startsWith("\n") ? "\n" : "\n\n") + after

  if (action === "divider") {
    const divider = "---\n\n"
    selectionStart = before.length + divider.length
    return { value: before + divider + selection + after, selectionStart, selectionEnd: selectionStart }
  }

  const placeholder = action === "heading" ? "Heading" : "List item"
  const lines = (text || placeholder).split(/\r?\n/)
  const prefix = (index: number) => action === "heading" ? "## " : action === "bullets" ? "- " : `${index + 1}. `
  const block = lines.map((line, index) => line.trim() ? prefix(index) + line.trim() : "").join("\n")
  selectionStart = before.length + prefix(0).length
  return { value: before + block + after, selectionStart, selectionEnd: before.length + block.length }
}

// Older toolbar selections could include spaces just inside the emphasis markers.
// Work on parsed text nodes so code, URLs, and escaped markers keep their meaning.
export function remarkRequestEmphasis() {
  return (tree: Root, file: { value: unknown }) => {
    const source = String(file.value)
    function restoreEmphasis(node: Node): Node[] {
      if (node.type === "text" && "value" in node && typeof node.value === "string") {
        const value = node.value
        const start = node.position?.start.offset
        const end = node.position?.end.offset
        if (start === undefined || end === undefined || source.slice(start, end) !== value) return [node]
        const parts: Node[] = []
        const textNode = (value: string) => ({ type: "text", value })
        let offset = 0
        for (const match of value.matchAll(/(?<![*_])(\*\*|_)([^*_\r\n]+)\1(?![*_])/g)) {
          const [full, marker, inner] = match
          const trimmed = inner.trim()
          if (!trimmed || trimmed === inner) continue
          const leading = inner.length - inner.trimStart().length
          const index = match.index!
          parts.push(textNode(value.slice(offset, index) + inner.slice(0, leading)))
          const emphasized: Parent = { type: marker === "**" ? "strong" : "emphasis", children: [textNode(trimmed)] }
          parts.push(emphasized, textNode(inner.slice(leading + trimmed.length)))
          offset = index + full.length
        }
        return offset ? [...parts, textNode(value.slice(offset))] : [node]
      }
      if ("children" in node) {
        const parent = node as Parent
        parent.children = parent.children.flatMap(restoreEmphasis)
      }
      return [node]
    }
    restoreEmphasis(tree)
  }
}
