import { markOverdueContractRenewals, refreshRenewalCycles, runContractRenewalNotifications, runRenewalHrFollowups, syncContractRenewalEmployees } from "./contractRenewalService"

let started = false
let running = false
let lastSyncDate = ""
function cairoClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value || ""
  return { date: get("year") + "-" + get("month") + "-" + get("day"), hour: Number(get("hour")) }
}
export async function runContractRenewalJob() {
  await syncContractRenewalEmployees()
  refreshRenewalCycles()
  const notices = await runContractRenewalNotifications()
  await runRenewalHrFollowups()
  return { notices, overdue: markOverdueContractRenewals() }
}
export function startContractRenewalScheduler() {
  if (started) return
  started = true
  const tick = async () => {
    const clock = cairoClock()
    const day = new Date(clock.date + "T00:00:00Z").getUTCDay()
    if (running || day === 5 || day === 6 || clock.hour < 9 || clock.hour >= 18) return
    running = true
    try {
      if (lastSyncDate !== clock.date) {
        try {
          await syncContractRenewalEmployees()
          lastSyncDate = clock.date
        } catch (error) { console.error("[contract-renewals] directory sync failed:", error) }
      }
      refreshRenewalCycles()
      await runContractRenewalNotifications()
      await runRenewalHrFollowups()
      markOverdueContractRenewals()
    } catch (error) { console.error("[contract-renewals] job failed:", error) }
    finally { running = false }
  }
  setTimeout(tick, 20_000)
  setInterval(tick, 5 * 60 * 1000)
}