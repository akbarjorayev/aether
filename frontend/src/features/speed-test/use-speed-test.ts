import { useCallback, useEffect, useRef, useState } from "react"

import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import type { SpeedPhase, SpeedTestState } from "@/lib/types"

const POLL_MS = 250
const RUNNING: SpeedPhase[] = ["latency", "download", "upload"]

export const isRunning = (phase: SpeedPhase) => RUNNING.includes(phase)

/** Starts the server-side speed test and polls its progress until it finishes. */
export function useSpeedTest(onPhaseChange: (state: SpeedTestState) => void) {
  const [state, setState] = useState<SpeedTestState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const lastPhase = useRef<SpeedPhase | null>(null)
  const notify = useRef(onPhaseChange)
  useEffect(() => {
    notify.current = onPhaseChange
  }, [onPhaseChange])

  const accept = useCallback((next: SpeedTestState) => {
    setState(next)
    if (next.phase !== lastPhase.current) {
      lastPhase.current = next.phase
      notify.current(next)
    }
  }, [])

  const poll = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      try {
        const next = await api.speedState()
        accept(next)
        if (isRunning(next.phase)) poll()
      } catch (cause) {
        setError(errorMessage(cause))
      }
    }, POLL_MS)
  }, [accept])

  const start = useCallback(async () => {
    setError(null)
    try {
      accept(await api.startSpeedTest())
      poll()
    } catch (cause) {
      setError(errorMessage(cause))
    }
  }, [accept, poll])

  useEffect(() => {
    api.speedState()
      .then((initial) => {
        // Only a test still in progress carries over into a freshly opened page. The server remembers the last
        // finished result, but showing a stale run as if it were current is misleading; start clean with "Go".
        if (!isRunning(initial.phase)) return
        lastPhase.current = initial.phase
        setState(initial)
        poll()
      })
      .catch(() => undefined) // the card simply shows "ready" if the server isn't up yet
    return () => window.clearTimeout(timer.current)
  }, [poll])

  return { state, error, start, running: state ? isRunning(state.phase) : false }
}
