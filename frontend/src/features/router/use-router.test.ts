import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useRouter } from "@/features/router/use-router"
import { api } from "@/lib/api"
import type { RouterState } from "@/lib/types"

vi.mock("@/lib/api", () => ({ api: { router: vi.fn() } }))

const CONNECTED: RouterState = {
  supported: true, host: "192.168.31.1", connected: true, status: null,
  info: { name: "HomeWiFi", model: null, hardware: null, firmware: null },
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("useRouter", () => {
  it("clears a polling error once the router answers again", async () => {
    vi.mocked(api.router)
      .mockResolvedValueOnce(CONNECTED)
      .mockRejectedValueOnce(new Error("The router didn't answer"))
      .mockResolvedValue(CONNECTED)
    const { result } = renderHook(() => useRouter())
    await act(() => vi.advanceTimersByTimeAsync(0)) // the first load; polling starts once it says "connected"
    await act(() => vi.advanceTimersByTimeAsync(2_000))
    expect(result.current.error).toBe("The router didn't answer")
    await act(() => vi.advanceTimersByTimeAsync(2_000))
    expect(result.current.error).toBeNull()
  })
})
