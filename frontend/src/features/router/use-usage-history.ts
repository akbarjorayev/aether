import { useEffect, useState } from "react"

import type { UsageRange } from "@/features/router/usage"
import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import type { UsageHistory } from "@/lib/types"

const REFRESH_MS = 30_000 // matches how often the server records a sample

/** Recorded traffic for a range (optionally one device), refreshed while the tab is visible. */
export function useUsageHistory(range: UsageRange, mac: string | null, enabled: boolean) {
  const [history, setHistory] = useState<UsageHistory | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || range === "live") return
    setHistory(null) // don't show the previous range's numbers under the new range's label
    let cancelled = false
    let timer: number | undefined
    const load = async () => {
      if (document.visibilityState === "visible") {
        try {
          const next = await api.routerHistory(range, mac)
          if (!cancelled) {
            setHistory(next)
            setError(null)
          }
        } catch (cause) {
          if (!cancelled) setError(errorMessage(cause))
        }
      }
      if (!cancelled) timer = window.setTimeout(load, REFRESH_MS)
    }
    void load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, range, mac])

  return { history: range === "live" ? null : history, error }
}
