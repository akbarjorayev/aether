import { createContext, useContext } from "react"

import type { Sighting } from "@/features/network-scan/sightings"
import type { CurrentLink } from "@/lib/format"
import type { DeviceScan, NearbyNetwork, Overview, PublicInfo, SavedProfileSummary } from "@/lib/types"

/** Data that loads in the background: the last good value stays visible when a refresh fails. */
export interface Loadable<T> {
  data: T | null
  error: string | null
}

export interface NetworkScan {
  overview: Loadable<Overview>
  networks: Loadable<NearbyNetwork[]>
  scan: Loadable<DeviceScan>
  profiles: Loadable<SavedProfileSummary[]>
  publicInfo: Loadable<PublicInfo>
  link: CurrentLink
  bestChannel: number | null
  scanning: boolean
  freshMacs: Set<string>
  scanCount: number
  runScan: () => Promise<void>
  sightingOf: (mac: string) => Sighting | null
}

export const NetworkScanContext = createContext<NetworkScan | null>(null)

/** Everything the network sweep found. Loaded once per session and on "Scan", never on page changes. */
export function useNetworkScan(): NetworkScan {
  const scan = useContext(NetworkScanContext)
  if (!scan) throw new Error("useNetworkScan must be used inside <NetworkScanProvider>")
  return scan
}
