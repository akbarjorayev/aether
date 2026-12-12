import { describe, expect, it } from "vitest"

import { SightingTracker } from "@/features/network-scan/sightings"

describe("SightingTracker", () => {
  it("marks nothing new on the first scan, because everything is new then", () => {
    const tracker = new SightingTracker(() => new Date(0))
    expect(tracker.record(["aa", "bb"])).toEqual(new Set())
    expect(tracker.scanCount).toBe(1)
  })

  it("marks devices that appear in a later scan as new", () => {
    const tracker = new SightingTracker(() => new Date(0))
    tracker.record(["aa"])
    expect(tracker.record(["aa", "cc"])).toEqual(new Set(["cc"]))
    expect(tracker.record(["aa", "cc"])).toEqual(new Set())
  })

  it("remembers when a device was first seen and how often", () => {
    let now = 1_000
    const tracker = new SightingTracker(() => new Date(now))
    tracker.record(["aa"])
    now = 5_000
    tracker.record(["aa"])
    expect(tracker.get("aa")).toEqual({ firstSeen: new Date(1_000), count: 2 })
    expect(tracker.get("zz")).toBeNull()
  })
})
