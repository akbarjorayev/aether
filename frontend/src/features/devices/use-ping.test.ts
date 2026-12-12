import { act, renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { usePing } from "@/features/devices/use-ping"
import { api } from "@/lib/api"

vi.mock("@/lib/api", () => ({ api: { ping: vi.fn() } }))

describe("usePing", () => {
  it("pings, keeps the result and reports a summary", async () => {
    vi.mocked(api.ping).mockResolvedValue({
      ip: "192.168.31.5", sent: 4, received: 3, loss_percent: 25, min_ms: 2, average_ms: 3, max_ms: 4, times_ms: [2, 3, 4],
    })
    const onPinged = vi.fn()
    const { result } = renderHook(() => usePing(onPinged))
    await act(() => result.current.ping("192.168.31.5"))
    expect(result.current.result?.received).toBe(3)
    expect(result.current.busy).toBe(false)
    expect(onPinged).toHaveBeenCalledWith("ping 192.168.31.5: 3/4 replies, avg 3.0 ms")
  })

  it("keeps the error message when the ping is refused", async () => {
    vi.mocked(api.ping).mockRejectedValue(new Error("8.8.8.8 is not on one of your local networks"))
    const { result } = renderHook(() => usePing(vi.fn()))
    await act(() => result.current.ping("8.8.8.8"))
    expect(result.current.error).toBe("8.8.8.8 is not on one of your local networks")
  })
})
