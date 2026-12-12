import { useEffect, useState } from "react"

import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import type { WifiConnection } from "@/lib/types"

const POLL_MS = 2000
const HISTORY = 90 // three minutes at one sample every two seconds

export interface SignalSample {
  time: string
  signal: number | null
}

/** Samples the Wi-Fi link every 2 s while `enabled` and the tab is visible. */
export function useSignalHistory(enabled: boolean) {
  const [samples, setSamples] = useState<SignalSample[]>([])
  const [current, setCurrent] = useState<WifiConnection | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    let cancelled = false

    const sample = async () => {
      if (document.visibilityState === "visible") {
        try {
          const { wifi } = await api.link()
          const connected = wifi.find((w) => w.state === "connected") ?? null
          if (cancelled) return
          setCurrent(connected)
          setError(null)
          const point = { time: new Date().toLocaleTimeString([], { hour12: false }), signal: connected?.signal_percent ?? null }
          setSamples((previous) => [...previous, point].slice(-HISTORY))
        } catch (cause) {
          if (!cancelled) setError(errorMessage(cause))
        }
      }
      if (!cancelled) timer = window.setTimeout(sample, POLL_MS)
    }

    void sample()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled])

  return { samples, current, error }
}
