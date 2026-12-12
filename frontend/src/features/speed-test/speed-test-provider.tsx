import { useCallback, useMemo, type ReactNode } from "react"

import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { SpeedTestContext } from "@/features/speed-test/speed-test-context"
import { useSpeedTest } from "@/features/speed-test/use-speed-test"
import { formatMbps, formatMs } from "@/lib/format"
import type { SpeedTestState } from "@/lib/types"

export function SpeedTestProvider({ children }: { children: ReactNode }) {
  const { write } = useActivityLog()

  const logPhase = useCallback((state: SpeedTestState) => {
    if (state.phase === "latency") write("info", "speed test → speed.cloudflare.com")
    if (state.phase === "download") write("ok", `ping ${formatMs(state.latency_ms)} ms · jitter ${formatMs(state.jitter_ms)} ms`)
    if (state.phase === "upload") write("ok", `download ${formatMbps(state.download_mbps)} Mbps`)
    if (state.phase === "done") write("ok", `upload ${formatMbps(state.upload_mbps)} Mbps · test complete`)
    if (state.phase === "error") write("error", `speed test failed: ${state.error}`)
  }, [write])

  const { state, error, running, start } = useSpeedTest(logPhase)
  const value = useMemo(() => ({ state, error, running, start }), [state, error, running, start])
  return <SpeedTestContext.Provider value={value}>{children}</SpeedTestContext.Provider>
}
