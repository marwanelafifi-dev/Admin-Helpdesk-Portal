export function invoiceCurrencyTotals(payload: Record<string, unknown>): [string, number][] {
  const totals = new Map<string, number>()
  const rows = Array.isArray(payload.invoiceRows) && payload.invoiceRows.length ? payload.invoiceRows : [payload]
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    const currency = typeof row.currency === "string" ? row.currency.trim().toUpperCase() : ""
    const amount = typeof row.amount === "number" || typeof row.amount === "string" && row.amount.trim()
      ? Number(row.amount)
      : NaN
    if (!/^[A-Z]{3}$/.test(currency) || !Number.isFinite(amount)) continue
    totals.set(currency, (totals.get(currency) ?? 0) + amount)
  }
  return [...totals].sort(([a], [b]) => a.localeCompare(b))
}

/** Group currencies before ordering amounts so the sort never compares unlike units. */
export function compareInvoiceTotals(a: [string, number][], b: [string, number][]): number {
  const currencyOrder = a.map(([currency]) => currency).join("/").localeCompare(b.map(([currency]) => currency).join("/"))
  if (currencyOrder) return currencyOrder
  for (let i = 0; i < a.length; i++) {
    const amountOrder = a[i][1] - b[i][1]
    if (amountOrder) return amountOrder
  }
  return 0
}
