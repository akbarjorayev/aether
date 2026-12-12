import { describe, expect, it } from "vitest"

import { dialPoint, GAUGE_SWEEP_DEGREES, scaleFraction, SCALE_TICKS_MBPS } from "@/features/speed-test/speed-scale"

describe("scaleFraction", () => {
  it("maps 0 to the start and the top of the scale to the end", () => {
    expect(scaleFraction(0)).toBe(0)
    expect(scaleFraction(1000)).toBeCloseTo(1)
  })

  it("is logarithmic, so slow lines still move the needle", () => {
    expect(scaleFraction(10)).toBeGreaterThan(0.3)
    expect(scaleFraction(100)).toBeGreaterThan(scaleFraction(10))
  })

  it("pins anything outside the dial to its ends", () => {
    expect(scaleFraction(5000)).toBe(1)
    expect(scaleFraction(-3)).toBe(0)
  })

  it("has ticks in rising order from 0 to the top", () => {
    expect(SCALE_TICKS_MBPS[0]).toBe(0)
    expect(SCALE_TICKS_MBPS.at(-1)).toBe(1000)
    expect([...SCALE_TICKS_MBPS].sort((a, b) => a - b)).toEqual(SCALE_TICKS_MBPS)
  })
})

describe("dialPoint", () => {
  const center = { x: 100, y: 100 }

  it("puts the middle of the scale straight up", () => {
    const point = dialPoint(center, 80, 0.5)
    expect(point.x).toBeCloseTo(100)
    expect(point.y).toBeCloseTo(20)
  })

  it("spreads the scale symmetrically over the sweep", () => {
    const start = dialPoint(center, 80, 0)
    const end = dialPoint(center, 80, 1)
    expect(start.y).toBeCloseTo(end.y)
    expect(start.x + end.x).toBeCloseTo(200)
    expect(GAUGE_SWEEP_DEGREES).toBe(240)
  })
})
