import { useCallback, useEffect, useState } from "react"

import { api } from "@/lib/api"
import { errorMessage as messageOf } from "@/lib/errors"
import type { RouterState } from "@/lib/types"

const POLL_MS = 2000

/** Router info, plus live per-device traffic every 2 s while logged in and the tab is visible. */
export function useRouter() {
  const [state, setState] = useState<RouterState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.router().then(setState).catch((cause) => setError(messageOf(cause)))
  }, [])

  const connected = state?.connected ?? false
  useEffect(() => {
    if (!connected) return
    let timer: number | undefined
    let cancelled = false
    const poll = async () => {
      if (document.visibilityState === "visible") {
        try {
          const next = await api.router()
          if (!cancelled) {
            setState(next)
            setError(null)
          }
        } catch (cause) {
          if (!cancelled) setError(messageOf(cause))
        }
      }
      if (!cancelled) timer = window.setTimeout(poll, POLL_MS)
    }
    timer = window.setTimeout(poll, POLL_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [connected])

  const run = useCallback(async (action: () => Promise<RouterState>) => {
    setBusy(true)
    setError(null)
    try {
      setState(await action())
      return true
    } catch (cause) {
      setError(messageOf(cause))
      return false
    } finally {
      setBusy(false)
    }
  }, [])

  const login = useCallback((password: string) => run(() => api.routerLogin(password)), [run])
  const logout = useCallback(() => run(api.routerLogout), [run])

  return { state, error, busy, login, logout }
}
