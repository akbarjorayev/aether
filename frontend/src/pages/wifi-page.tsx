import { useCallback } from "react"

import { ConnectionSummary } from "@/app/connection-summary"
import { PageHeader } from "@/components/page-header"
import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import { AirwavesCard } from "@/features/wifi/airwaves-card"
import { ChannelsCard } from "@/features/wifi/channels-card"
import { SavedCard } from "@/features/wifi/saved-card"

export function WifiPage() {
  const { networks, profiles, link } = useNetworkScan()
  const { write } = useActivityLog()
  const logRead = useCallback((name: string) => write("info", `read saved profile "${name}"`), [write])

  return (
    <>
      <PageHeader title="Wi-Fi" aside={<ConnectionSummary />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <AirwavesCard networks={networks.data} error={networks.error} ownSsid={link.wifi?.ssid ?? null} />
        </div>
        <ChannelsCard networks={networks.data} wifi={link.wifi} />
        <div className="lg:col-span-3">
          <SavedCard profiles={profiles.data} error={profiles.error} onRead={logRead} />
        </div>
      </div>
    </>
  )
}
