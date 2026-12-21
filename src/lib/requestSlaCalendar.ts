export type LocalDate = { year: number; month: number; day: number }

const cairoFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
})

export function cairoDate(value: Date): LocalDate {
  const parts = cairoFormatter.formatToParts(value)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value)
  return { year: part("year"), month: part("month"), day: part("day") }
}

export function dateKey(value: LocalDate): string {
  return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`
}

function addCalendarDay(value: LocalDate): LocalDate {
  const next = new Date(Date.UTC(value.year, value.month - 1, value.day + 1))
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }
}

export function isWorkingDay(value: LocalDate): boolean {
  const weekday = new Date(Date.UTC(value.year, value.month - 1, value.day)).getUTCDay()
  return weekday !== 5 && weekday !== 6
}

export function addWorkingDays(value: LocalDate, count: number, isExcluded?: (day: LocalDate) => boolean): LocalDate {
  let current = value
  let added = 0
  while (added < count) {
    current = addCalendarDay(current)
    if (isWorkingDay(current) && !isExcluded?.(current)) added += 1
  }
  return current
}

export function requireSlaWorkingDay() {
  if (!isWorkingDay(cairoDate(new Date()))) throw new Error("SLA email deferred until the next Cairo working day.")
}
