import { ConnectionSummary } from "@/app/connection-summary"
import { PageHeader } from "@/components/page-header"
import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { LogCard } from "@/features/activity-log/log-card"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import { LinkCard } from "@/features/overview/link-card"
import { SignalCard } from "@/features/overview/signal-card"
import { SpeedCard } from "@/features/speed-test/speed-card"
import { useSpeedTestState } from "@/features/speed-test/speed-test-context"

export function OverviewPage() {
  const { link, overview } = useNetworkScan()
  const speed = useSpeedTestState()
  const { entries } = useActivityLog()

  return (
    <>
      <PageHeader title="Overview" aside={<ConnectionSummary />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <LinkCard link={link} loaded={overview.data !== null} error={overview.error} />
        </div>
        <SpeedCard
          state={speed.state}
          error={speed.error}
          running={speed.running}
          linkRates={{ down: link.wifi?.receive_mbps ?? null, up: link.wifi?.transmit_mbps ?? null }}
          onStart={speed.start}
        />
        <div className="lg:col-span-2">
          <SignalCard />
        </div>
        <LogCard entries={entries} />
      </div>
    </>
  )
}
