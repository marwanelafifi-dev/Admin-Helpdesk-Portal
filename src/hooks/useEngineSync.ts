"use client"

import { useEffect, useLayoutEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { clearRequestCache, retryPendingPushes, setRequestCacheOwner, syncFromServer } from "@/services/engineService"
import { clearCompanyDataCache, syncCompanyDataFromServer } from "@/lib/companyDataStore"

const MIN_PULL_GAP_MS = 20_000

export function useEngineSync(intervalMs = 60_000) {
  const { data: session, status } = useSession()
  const userId = status === "authenticated" ? session?.user?.id ?? null : null
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (setRequestCacheOwner(userId)) clearCompanyDataCache()
  }, [userId])

  useEffect(() => {
    if (!userId) return

    let inFlight = false
    let cancelled = false
    let lastPullAt = 0
    const pull = async () => {
      if (cancelled || inFlight || Date.now() - lastPullAt < MIN_PULL_GAP_MS) return
      inFlight = true
      lastPullAt = Date.now()
      try {
        await Promise.all([syncFromServer(), syncCompanyDataFromServer()])
        if (!cancelled) {
          setLoadedUserId(userId)
          await retryPendingPushes()
        }
      } finally {
        inFlight = false
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void pull()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "arp_global_clear_broadcast") return
      clearRequestCache()
      clearCompanyDataCache()
      lastPullAt = 0
      void pull()
    }

    void pull()
    const interval = window.setInterval(pull, intervalMs)
    window.addEventListener("focus", pull)
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("storage", onStorage)
    return () => {
      cancelled = true
      window.clearInterval(interval)
      window.removeEventListener("focus", pull)
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("storage", onStorage)
    }
  }, [userId, intervalMs])
  return userId !== null && loadedUserId === userId
}
