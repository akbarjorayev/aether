import { useNetworkScan } from "@/features/network-scan/network-scan-context"

function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="max-w-48 truncate text-sm font-medium">{value ?? "—"}</dd>
    </div>
  )
}

/** Where this PC is right now: shown beside every page title. */
export function ConnectionSummary() {
  const { link, overview, publicInfo } = useNetworkScan()
  const network = link.wifi?.ssid ?? (link.iface ? `${link.iface.alias} (cable)` : "Offline")
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {/* Until the first overview arrives we don't know yet: a dash, not a false "Offline". */}
      <Fact label="Network" value={overview.data ? network : null} />
      <Fact label="This PC" value={link.iface?.ip} />
      <Fact label="Internet address" value={publicInfo.data?.ip} />
    </dl>
  )
}
