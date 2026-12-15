export async function register() {
  // The backup worker owns archive creation. The web process only monitors
  // backup health, so a slow attachment backup cannot block portal traffic.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startBackupHealthMonitor } = await import("@/lib/backupCron")
    const { startAnnouncementScheduler } = await import("@/lib/announcementScheduler")
    const { startRequestSlaReminderScheduler } = await import("@/lib/financeSlaReminderScheduler")
    const { startAdminSlaReminderScheduler } = await import("@/lib/adminSlaReminderScheduler")
    const { startContractRenewalScheduler } = await import("@/lib/contractRenewalScheduler")
    if (process.env.NEXT_PHASE !== "phase-production-build") {
      const { withdrawLegacyRenewalPreviews } = await import("@/lib/renewalPreviewCleanup")
      try {
        withdrawLegacyRenewalPreviews()
      } catch (error) {
        console.error("[contract-renewals] Could not clean up legacy previews", error)
      }
      const { startDecisionEmailWorker } = await import("@/lib/approvalNotify")
      startDecisionEmailWorker()
      startContractRenewalScheduler()
    }
    startBackupHealthMonitor()
    startAnnouncementScheduler()
    startRequestSlaReminderScheduler()
    startAdminSlaReminderScheduler()
  }
}
