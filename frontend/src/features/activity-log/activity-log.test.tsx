import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { MAX_LOG_ENTRIES, useActivityLog } from "@/features/activity-log/activity-log-context"
import { ActivityLogProvider } from "@/features/activity-log/activity-log-provider"

describe("activity log", () => {
  it("keeps only the newest entries, in order", () => {
    const { result } = renderHook(() => useActivityLog(), { wrapper: ActivityLogProvider })
    act(() => {
      for (let i = 1; i <= MAX_LOG_ENTRIES + 5; i += 1) result.current.write("info", `line ${i}`)
    })
    const { entries } = result.current
    expect(entries).toHaveLength(MAX_LOG_ENTRIES)
    expect(entries[0].message).toBe("line 6")
    expect(entries.at(-1)?.message).toBe(`line ${MAX_LOG_ENTRIES + 5}`)
  })

  it("refuses to be used outside its provider", () => {
    expect(() => renderHook(() => useActivityLog())).toThrow(/ActivityLogProvider/)
  })
})
