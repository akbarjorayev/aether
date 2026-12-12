import { describe, expect, it } from "vitest"

import { buildUsageRows } from "@/features/router/usage"
import type { DeviceUsage, RouterStatus, UsageHistory } from "@/lib/types"

const usage = (mac: string, downloaded: number, overrides: Partial<DeviceUsage> = {}): DeviceUsage => ({
  mac, name: null, online_seconds: 60, download_bps: 0, upload_bps: 0, downloaded_bytes: downloaded, uploaded_bytes: 0, ...overrides,
})
const status = (devices: DeviceUsage[]): RouterStatus => ({
  uptime_seconds: 0, cpu_load_percent: null, memory_percent: null, wan_download_bps: 0, wan_upload_bps: 0,
  wan_downloaded_bytes: 0, wan_uploaded_bytes: 0, devices,
})
const history = (totals: Array<[string, number]>): UsageHistory => ({
  range: "24h", bucket_seconds: 1800, since: 0, recording_since: 0, timeline: [],
  devices: totals.map(([mac, downloaded]) => ({ mac, name: null, downloaded_bytes: downloaded, uploaded_bytes: 0 })),
})

describe("buildUsageRows", () => {
  it("uses the router's own counters for 'since connected'", () => {
    const rows = buildUsageRows("live", status([usage("aa", 100), usage("bb", 500, { name: "TV" })]), null, [])
    expect(rows.map((row) => [row.name, row.downloaded])).toEqual([["TV", 500], ["aa", 100]])
  })

  it("merges recorded history with devices that are online now", () => {
    const rows = buildUsageRows("24h", status([usage("bb", 9, { download_bps: 10 })]), history([["aa", 700]]), [])
    expect(rows.map((row) => row.mac)).toEqual(["aa", "bb"])
    expect(rows[0]).toMatchObject({ downloaded: 700, online: false })
    expect(rows[1]).toMatchObject({ downloaded: 0, downNow: 10, online: true })
  })
})
