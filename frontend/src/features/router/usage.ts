import { deviceName } from "@/features/devices/kinds"
import type { Device, RouterStatus, UsageHistory } from "@/lib/types"

export type UsageRange = "live" | "1h" | "24h" | "7d" | "30d"

export const USAGE_RANGES: ReadonlyArray<{ value: UsageRange; label: string }> = [
  { value: "live", label: "Live" },
  { value: "1h", label: "1 hour" },
  { value: "24h", label: "24 hours" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
]

export interface UsageRow {
  mac: string
  name: string
  device: Device | undefined
  downloaded: number // bytes in the selected range
  uploaded: number
  downNow: number // bytes per second right now
  upNow: number
  online: boolean
}

/**
 * One row per device: totals come from the router's own counters ("live") or from Aether's recorded history,
 * current speeds always come from the live router status.
 */
export function buildUsageRows(range: UsageRange, status: RouterStatus, history: UsageHistory | null, devices: Device[]): UsageRow[] {
  const scanned = new Map(devices.map((device) => [device.mac, device]))
  const live = new Map(status.devices.map((usage) => [usage.mac, usage]))
  const recorded = new Map((history?.devices ?? []).map((total) => [total.mac, total]))
  const macs = range === "live" ? [...live.keys()] : [...new Set([...recorded.keys(), ...live.keys()])]

  return macs
    .map((mac) => {
      const now = live.get(mac)
      const total = recorded.get(mac)
      const device = scanned.get(mac)
      return {
        mac,
        name: now?.name || total?.name || (device ? deviceName(device) : mac),
        device,
        downloaded: range === "live" ? now?.downloaded_bytes ?? 0 : total?.downloaded_bytes ?? 0,
        uploaded: range === "live" ? now?.uploaded_bytes ?? 0 : total?.uploaded_bytes ?? 0,
        downNow: now?.download_bps ?? 0,
        upNow: now?.upload_bps ?? 0,
        online: now !== undefined && now.online_seconds > 0,
      }
    })
    .sort((a, b) => b.downloaded + b.uploaded - (a.downloaded + a.uploaded) || b.downNow + b.upNow - (a.downNow + a.upNow))
}
