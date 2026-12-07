import { markOverdueContractRenewals, refreshRenewalCycles, runContractRenewalNotifications, runRenewalHrFollowups, syncContractRenewalEmployees } from "./contractRenewalService"
import { nextRenewalRun, renewalSlotAt } from "./contractRenewals"
import { claimRenewalSlot } from "./contractRenewalStore"

let started = false

export async function runContractRenewalJob() {
  try {
    await syncContractRenewalEmployees()
  } catch (error) {
    console.error("[contract-renewals] directory sync failed:", error)
  }
  refreshRenewalCycles()
  const notices = await runContractRenewalNotifications()
  await runRenewalHrFollowups()
  return { notices, overdue: markOverdueContractRenewals() }
}

export function startContractRenewalScheduler() {
  if (started) return
  started = true
  const tick = async () => {
    const slot = renewalSlotAt()
    try {
      // Persist the slot before work so restarting the app cannot repeat it.
      if (slot && claimRenewalSlot(slot)) await runContractRenewalJob()
    } catch (error) {
      console.error("[contract-renewals] job failed:", error)
    } finally {
      const latest = renewalSlotAt()
      // A long-running morning job can finish after the afternoon slot.
      const delay = latest && slot && latest > slot ? 0 : nextRenewalRun().getTime() - Date.now()
      setTimeout(tick, Math.max(0, delay))
    }
  }
  // Resume the latest due slot after startup, then sleep until the next run.
  setTimeout(tick, 20_000)
}