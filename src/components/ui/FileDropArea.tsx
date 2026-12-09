"use client"

import { useState, type DragEvent, type ReactNode } from "react"
import { cn } from "@/lib/utils"

interface FileDropAreaProps {
  children: ReactNode
  className?: string
  disabled?: boolean
}

function acceptsFile(file: File, accept: string) {
  if (!accept.trim()) return true
  const mime = file.type.toLowerCase()
  return accept.toLowerCase().split(",").some(value => {
    const rule = value.trim()
    if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule)
    if (rule.endsWith("/*")) return mime.startsWith(rule.slice(0, -1))
    return mime !== "" && mime === rule
  })
}

/** Route desktop drops through this field's picker, including its existing validation and previews. */
export function FileDropArea({ children, className, disabled }: FileDropAreaProps) {
  const [active, setActive] = useState(false)
  const [error, setError] = useState("")

  function fileTarget(event: DragEvent<HTMLDivElement>) {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return
    event.preventDefault()
    event.stopPropagation()
    const input = event.currentTarget.querySelector<HTMLInputElement>('input[type="file"]')
    if (!input || disabled || input.matches(":disabled")) {
      event.dataTransfer.dropEffect = "none"
      return
    }
    event.dataTransfer.dropEffect = "copy"
    return input
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    setActive(false)
    const input = fileTarget(event)
    if (!input) return
    const { files, items } = event.dataTransfer
    if (!files.length || Array.from(items).some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
      setError("Choose individual files to upload.")
      return
    }
    if (!input.multiple && files.length > 1) {
      setError("Drop one file at a time in this field.")
      return
    }
    const invalid = Array.from(files).find(file => !acceptsFile(file, input.accept))
    if (invalid) {
      setError(`${invalid.name} cannot be added. Accepted file types: ${input.accept}.`)
      return
    }
    setError("")
    input.files = files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  }

  return <div
    className={cn(className, active && "rounded-md outline outline-2 outline-offset-2 outline-primary bg-accent/50")}
    onDragEnter={event => { if (fileTarget(event)) setActive(true) }}
    onDragOver={event => { if (fileTarget(event)) setActive(true) }}
    onDragLeave={event => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setActive(false)
    }}
    onDrop={drop}
    onChangeCapture={event => { if (event.target instanceof HTMLInputElement && event.target.type === "file") setError("") }}
  >
    {children}
    {error && <p role="alert" className="mt-1 min-w-0 break-words text-sm text-destructive">{error}</p>}
  </div>
}
