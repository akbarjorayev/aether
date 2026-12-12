import { useCallback, useState } from "react"

import { ConnectionSummary } from "@/app/connection-summary"
import { PageHeader } from "@/components/page-header"
import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { DeviceSheet } from "@/features/devices/device-sheet"
import { DevicesCard } from "@/features/devices/devices-card"
import { RadarCard } from "@/features/devices/radar-card"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import type { Device } from "@/lib/types"

export function DevicesPage() {
  const { scan, freshMacs, scanning, scanCount, sightingOf } = useNetworkScan()
  const { write } = useActivityLog()
  const [selected, setSelected] = useState<Device | null>(null)
  const logPing = useCallback((message: string) => write("info", message), [write])
  const devices = scan.data?.devices ?? []

  return (
    <>
      <PageHeader title="Devices" aside={<ConnectionSummary />} />
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <RadarCard devices={devices} freshMacs={freshMacs} scanning={scanning} onSelect={setSelected} />
        </div>
        <div className="lg:col-span-3">
          <DevicesCard scan={scan.data} error={scan.error} freshMacs={freshMacs} onSelect={setSelected} />
        </div>
      </div>
      <DeviceSheet
        device={selected}
        sighting={selected ? sightingOf(selected.mac) : null}
        scanCount={scanCount}
        onClose={() => setSelected(null)}
        onPinged={logPing}
      />
    </>
  )
}
