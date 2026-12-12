import type { NetworkInterface, Overview, WifiConnection } from "@/lib/types"

export const WIFI_GENERATIONS: Record<string, string> = {
  "802.11be": "Wi-Fi 7",
  "802.11ax": "Wi-Fi 6",
  "802.11ac": "Wi-Fi 5",
  "802.11n": "Wi-Fi 4",
  "802.11g": "Wi-Fi 3",
  "802.11a": "Wi-Fi 2",
  "802.11b": "Wi-Fi 1",
}

export const formatMs = (value: number | null | undefined) =>
  value == null ? "—" : value < 10 ? value.toFixed(1) : String(Math.round(value))

/** Response time of a device that is online. Some devices are there but ignore pings, so there's no time to show. */
export const formatReply = (latencyMs: number | null) => (latencyMs === null ? "No ping" : `${formatMs(latencyMs)} ms`)

export const formatMbps = (value: number | null | undefined) =>
  value == null ? "—" : value >= 100 ? String(Math.round(value)) : value.toFixed(1)

/** "1 network", "6 networks". English-only, like the rest of the UI. */
export const countOf = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`

export const formatTime =(iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString() : "—")

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"]

/** Live rate in bytes/second, shown the way internet plans are sold: bits per second. */
export function formatRate(bytesPerSecond: number) {
  const bits = bytesPerSecond * 8
  if (bits >= 1_000_000) return `${(bits / 1_000_000).toFixed(bits >= 10_000_000 ? 0 : 1)} Mbps`
  if (bits >= 1_000) return `${Math.round(bits / 1_000)} Kbps`
  return bits > 0 ? `${Math.round(bits)} bps` : "0"
}

export function formatBytes(bytes: number) {
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < BYTE_UNITS.length - 1) {
    value /= 1000
    unit += 1
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${BYTE_UNITS[unit]}`
}

export function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days) return `${days}d ${hours}h`
  if (hours) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function countryName(code: string | null | undefined) {
  if (!code) return "—"
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code
  } catch {
    return code
  }
}

export function signalQuality(percent: number) {
  if (percent >= 80) return "Excellent"
  if (percent >= 60) return "Good"
  if (percent >= 40) return "Fair"
  return "Weak"
}

export interface CurrentLink {
  wifi: WifiConnection | null
  iface: NetworkInterface | null
  hosting: NetworkInterface | null
}

/** The connected Wi-Fi adapter plus its matching IP interface (or the wired one when there's no Wi-Fi). */
export function currentLink(overview: Overview | null): CurrentLink {
  if (!overview) return { wifi: null, iface: null, hosting: null }
  const wifi = overview.wifi.find((w) => w.state === "connected") ?? null
  const iface =
    overview.interfaces.find((i) => wifi && i.alias === wifi.adapter) ?? overview.interfaces.find((i) => i.gateway) ?? null
  return { wifi, iface, hosting: overview.interfaces.find((i) => i.is_hosting_hotspot) ?? null }
}
