export function isSessionRevoked(issuedAt: unknown, cutoff: number): boolean {
  if (cutoff <= 0) return false
  return typeof issuedAt !== "number" || !Number.isFinite(issuedAt) || issuedAt <= cutoff
}
