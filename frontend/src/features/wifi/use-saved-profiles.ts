import { useCallback, useEffect, useRef, useState } from "react"

import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import type { SavedProfile } from "@/lib/types"

/** Long enough to type a password into a phone, short enough that it isn't left on screen. */
export const AUTO_HIDE_MS = 60_000

export type Revealed = { profile: SavedProfile } | { error: string } | "loading"

/**
 * Saved Wi-Fi details, read one network at a time and only when asked. Hiding one drops its password from memory,
 * and it hides by itself after a minute.
 */
export function useSavedProfiles(onRead: (name: string) => void) {
  const [revealed, setRevealed] = useState<Record<string, Revealed>>({})
  const hideTimers = useRef(new Map<string, number>())

  useEffect(() => {
    const timers = hideTimers.current
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const hide = useCallback((name: string) => {
    window.clearTimeout(hideTimers.current.get(name))
    hideTimers.current.delete(name)
    setRevealed(({ [name]: _hidden, ...rest }) => rest)
  }, [])

  // The user may have hidden the network again while it was loading; then its answer is dropped.
  const settle = useCallback((name: string, outcome: Revealed) => {
    setRevealed((current) => (current[name] === "loading" ? { ...current, [name]: outcome } : current))
  }, [])

  const toggle = useCallback(async (name: string) => {
    if (revealed[name]) {
      hide(name)
      return
    }
    setRevealed((current) => ({ ...current, [name]: "loading" }))
    try {
      const profile = await api.profile(name)
      settle(name, { profile })
      window.clearTimeout(hideTimers.current.get(name))
      hideTimers.current.set(name, window.setTimeout(() => hide(name), AUTO_HIDE_MS))
      onRead(name)
    } catch (error) {
      settle(name, { error: errorMessage(error) })
    }
  }, [revealed, hide, settle, onRead])

  return { revealed, toggle }
}
