import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { useRetained } from "@/lib/use-retained"

describe("useRetained", () => {
  it("keeps showing the last value after it is cleared, so closing panels don't go blank mid-animation", () => {
    const { result, rerender } = renderHook(({ value }) => useRetained(value), { initialProps: { value: null as string | null } })
    expect(result.current).toBeNull()

    rerender({ value: "router" })
    expect(result.current).toBe("router")

    rerender({ value: null })
    expect(result.current).toBe("router")

    rerender({ value: "speed" })
    expect(result.current).toBe("speed")
  })
})
