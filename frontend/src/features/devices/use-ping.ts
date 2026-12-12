import { useCallback, useState } from "react"

import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import { formatMs } from "@/lib/format"
import type { PingResult } from "@/lib/types"

/** Pings one device on demand. */
export function usePing(onPinged: (message: string) => void) {
  const [result, setResult] = useState<PingResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const ping = useCallback(async (ip: string) => {
    setBusy(true)
    setError(null)
    try {
      const next = await api.ping(ip)
      setResult(next)
      onPinged(`ping ${ip}: ${next.received}/${next.sent} replies, avg ${formatMs(next.average_ms)} ms`)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }, [onPinged])

  return { result, error, busy, ping }
}
