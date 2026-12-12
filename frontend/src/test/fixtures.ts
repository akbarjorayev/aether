import type { Device, DeviceScan, Overview, SpeedTestState } from "@/lib/types"

export const makeDevice = (overrides: Partial<Device> = {}): Device => ({
  ip: "192.168.31.50", mac: "00:00:5e:00:53:02", role: "device", network: "Wi-Fi", online: true, latency_ms: 4,
  private_mac: false, vendor: null, hostname: null, ...overrides,
})

export const makeScan = (devices: Device[]): DeviceScan => ({ devices, vendor_db_ready: true, scanned_at: "2026-12-11T10:00:00" })

export const EMPTY_OVERVIEW: Overview = { wifi: [], interfaces: [] }

export const makeSpeedState = (overrides: Partial<SpeedTestState> = {}): SpeedTestState => ({
  phase: "idle", progress: 0, live_mbps: null, latency_ms: null, jitter_ms: null, download_mbps: null,
  upload_mbps: null, public_ip: null, country: null, server: null, error: null, ...overrides,
})
