import { describe, expect, it } from "vitest"

import { countOf, currentLink, formatBytes, formatDuration, formatMbps, formatMs, formatRate, formatReply, signalQuality } from "@/lib/format"
import type { NetworkInterface, Overview, WifiConnection } from "@/lib/types"

describe("countOf", () => {
  it("uses the singular for exactly one", () => {
    expect(countOf(1, "network")).toBe("1 network")
    expect(countOf(0, "network")).toBe("0 networks")
    expect(countOf(6, "device")).toBe("6 devices")
  })
})

describe("number formatting", () => {
  it("shows a dash for missing values", () => {
    expect(formatMs(null)).toBe("—")
    expect(formatMbps(undefined)).toBe("—")
  })

  it("says so when an online device ignores pings, instead of a dash with a unit", () => {
    expect(formatReply(null)).toBe("No ping")
    expect(formatReply(0)).toBe("0.0 ms")
    expect(formatReply(39)).toBe("39 ms")
  })

  it("keeps one decimal only for small values", () => {
    expect(formatMs(4.26)).toBe("4.3")
    expect(formatMs(12.6)).toBe("13")
    expect(formatMbps(42.37)).toBe("42.4")
    expect(formatMbps(512.4)).toBe("512")
  })

  it("shows live rates in bits per second, the way plans are sold", () => {
    expect(formatRate(1_500_000)).toBe("12 Mbps")
    expect(formatRate(100_000)).toBe("800 Kbps")
    expect(formatRate(0)).toBe("0")
  })

  it("scales bytes with decimal units", () => {
    expect(formatBytes(512)).toBe("512 B")
    expect(formatBytes(1500)).toBe("1.5 KB")
    expect(formatBytes(250_000_000)).toBe("250 MB")
  })

  it("shows durations with their two largest units", () => {
    expect(formatDuration(90_061)).toBe("1d 1h")
    expect(formatDuration(3_720)).toBe("1h 2m")
    expect(formatDuration(59)).toBe("0m")
  })

  it("names signal strength bands", () => {
    expect(signalQuality(80)).toBe("Excellent")
    expect(signalQuality(60)).toBe("Good")
    expect(signalQuality(40)).toBe("Fair")
    expect(signalQuality(39)).toBe("Weak")
  })
})

const wifi = (overrides: Partial<WifiConnection>): WifiConnection => ({
  adapter: "Wi-Fi", adapter_description: "", adapter_mac: "", state: "connected", ssid: "Home", bssid: null,
  band: null, channel: null, radio_type: null, authentication: null, cipher: null, receive_mbps: null,
  transmit_mbps: null, signal_percent: null, rssi_dbm: null, profile: null, ...overrides,
})

const iface = (overrides: Partial<NetworkInterface>): NetworkInterface => ({
  index: 1, alias: "Wi-Fi", description: "", ip: "192.168.31.20", prefix_length: 24, mac: "", gateway: null,
  dns_servers: [], link_speed: "", is_hosting_hotspot: false, ...overrides,
})

describe("currentLink", () => {
  it("is empty before the overview loads", () => {
    expect(currentLink(null)).toEqual({ wifi: null, iface: null, hosting: null })
  })

  it("pairs the connected Wi-Fi adapter with its interface", () => {
    const overview: Overview = {
      wifi: [wifi({ adapter: "Wi-Fi 2", state: "disconnected" }), wifi({ adapter: "Wi-Fi" })],
      interfaces: [iface({ alias: "Ethernet", ip: "10.0.0.2", gateway: "10.0.0.1" }), iface({ alias: "Wi-Fi" })],
    }
    const link = currentLink(overview)
    expect(link.wifi?.adapter).toBe("Wi-Fi")
    expect(link.iface?.alias).toBe("Wi-Fi")
  })

  it("falls back to the wired interface with a gateway and spots a hosted hotspot", () => {
    const overview: Overview = {
      wifi: [],
      interfaces: [iface({ alias: "Ethernet", gateway: "10.0.0.1" }), iface({ alias: "Local Area Connection* 3", ip: "192.168.137.1", is_hosting_hotspot: true })],
    }
    const link = currentLink(overview)
    expect(link.wifi).toBeNull()
    expect(link.iface?.alias).toBe("Ethernet")
    expect(link.hosting?.ip).toBe("192.168.137.1")
  })
})
