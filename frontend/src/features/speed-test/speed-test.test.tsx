import { act, render, renderHook, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { ActivityLogProvider } from "@/features/activity-log/activity-log-provider"
import { useSpeedTestState } from "@/features/speed-test/speed-test-context"
import { SpeedTestProvider } from "@/features/speed-test/speed-test-provider"
import { api } from "@/lib/api"
import { makeSpeedState } from "@/test/fixtures"

vi.mock("@/lib/api", () => ({ api: { speedState: vi.fn(), startSpeedTest: vi.fn() } }))

const mocked = vi.mocked(api)
const POLL_MS = 250

function Providers({ children }: { children: ReactNode }) {
  return (
    <ActivityLogProvider>
      <SpeedTestProvider>{children}</SpeedTestProvider>
    </ActivityLogProvider>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  mocked.speedState.mockResolvedValue(makeSpeedState())
})

afterEach(() => vi.useRealTimers())

describe("speed test", () => {
  it("keeps polling and logging while no page shows the speed card", async () => {
    mocked.startSpeedTest.mockResolvedValue({ ...makeSpeedState({ phase: "latency" }), started: true })
    function LogSpy() {
      return <ul>{useActivityLog().entries.map((entry) => <li key={entry.id}>{entry.message}</li>)}</ul>
    }
    function Starter() {
      const { start } = useSpeedTestState()
      return <button onClick={start}>start</button>
    }

    const { getByText, rerender } = render(<Providers><LogSpy /><Starter /></Providers>)
    await act(async () => getByText("start").click())
    rerender(<Providers><LogSpy /></Providers>)

    mocked.speedState.mockResolvedValueOnce(makeSpeedState({ phase: "download", latency_ms: 12, jitter_ms: 1 }))
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS))
    mocked.speedState.mockResolvedValueOnce(makeSpeedState({ phase: "done", download_mbps: 95, upload_mbps: 40 }))
    await act(() => vi.advanceTimersByTimeAsync(POLL_MS))

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "speed test → speed.cloudflare.com",
      "ping 12 ms · jitter 1.0 ms",
      "upload 40.0 Mbps · test complete",
    ])
  })

  it("opens clean: a result finished before the page loaded is not shown again", async () => {
    mocked.speedState.mockResolvedValue(makeSpeedState({ phase: "done", download_mbps: 64.3, upload_mbps: 29.5 }))
    const { result } = renderHook(() => useSpeedTestState(), { wrapper: Providers })
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current.state?.phase ?? "idle").toBe("idle")
    expect(result.current.state?.download_mbps ?? null).toBeNull()
  })

  it("picks up a test that is still running when the page opens", async () => {
    mocked.speedState.mockResolvedValue(makeSpeedState({ phase: "download", live_mbps: 50, progress: 0.4 }))
    const { result } = renderHook(() => useSpeedTestState(), { wrapper: Providers })
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current.state?.phase).toBe("download")
    expect(result.current.running).toBe(true)
  })

  it("reports a failure to start", async () => {
    mocked.startSpeedTest.mockRejectedValue(new Error("Can't reach Aether's server. Is it still running?"))
    const { result } = renderHook(() => useSpeedTestState(), { wrapper: Providers })
    await act(() => result.current.start())
    expect(result.current.error).toBe("Can't reach Aether's server. Is it still running?")
    expect(result.current.running).toBe(false)
  })
})
