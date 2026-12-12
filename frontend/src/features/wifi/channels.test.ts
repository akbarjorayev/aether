import { describe, expect, it } from "vitest"

import { channelCrowding, fiveGhzChannels } from "@/features/wifi/channels"
import type { AccessPoint, NearbyNetwork } from "@/lib/types"

const ap = (channel: number, band: string, signal = 80): AccessPoint => ({
  bssid: `aa:bb:cc:00:00:${channel}`, signal_percent: signal, radio_type: null, band, channel, connected_stations: null,
})
const network = (ssid: string, ...accessPoints: AccessPoint[]): NearbyNetwork => ({
  ssid, authentication: null, encryption: null, access_points: accessPoints,
})

describe("channelCrowding", () => {
  it("recommends the free non-overlapping channel", () => {
    const { best } = channelCrowding([network("A", ap(1, "2.4 GHz")), network("B", ap(6, "2.4 GHz"))], "Home")
    expect(best).toBe(11)
  })

  it("leaves our own network out, because we are choosing a channel for it", () => {
    const { rows } = channelCrowding([network("Home", ap(6, "2.4 GHz"))], "Home")
    expect(rows.every((row) => row.score === 0)).toBe(true)
  })

  it("counts networks per channel and ignores 5 GHz", () => {
    const { rows } = channelCrowding([network("A", ap(1, "2.4 GHz")), network("B", ap(1, "2.4 GHz"), ap(36, "5 GHz"))], null)
    expect(rows[0]).toMatchObject({ channel: 1, networks: 2 })
    expect(rows).toHaveLength(13)
  })
})

describe("fiveGhzChannels", () => {
  it("tallies 5 GHz channels in ascending order", () => {
    const networks = [network("A", ap(44, "5 GHz"), ap(36, "5 GHz")), network("B", ap(44, "5 GHz"), ap(6, "2.4 GHz"))]
    expect(fiveGhzChannels(networks)).toEqual([[36, 1], [44, 2]])
  })
})
