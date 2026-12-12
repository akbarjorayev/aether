import { ConnectionSummary } from "@/app/connection-summary"
import { PageHeader } from "@/components/page-header"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import { RouterCard } from "@/features/router/router-card"

export function RouterPage() {
  const { scan } = useNetworkScan()
  return (
    <>
      <PageHeader title="Router" aside={<ConnectionSummary />} />
      <RouterCard devices={scan.data?.devices ?? []} />
    </>
  )
}
