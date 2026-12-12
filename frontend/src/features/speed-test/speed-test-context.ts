import { createContext, useContext } from "react"

import type { SpeedTestState } from "@/lib/types"

export interface SpeedTestControl {
  state: SpeedTestState | null
  error: string | null
  running: boolean
  start: () => Promise<void>
}

export const SpeedTestContext = createContext<SpeedTestControl | null>(null)

/** The server-side speed test. Lives above the pages, so a running test keeps going while you browse. */
export function useSpeedTestState(): SpeedTestControl {
  const control = useContext(SpeedTestContext)
  if (!control) throw new Error("useSpeedTestState must be used inside <SpeedTestProvider>")
  return control
}
