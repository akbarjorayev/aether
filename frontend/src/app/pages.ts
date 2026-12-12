import { DevicesIcon, GaugeIcon, ShareNetworkIcon, WifiHighIcon, type Icon } from "@phosphor-icons/react"

export interface PageLink {
  path: string
  label: string
  icon: Icon
}

/** The four pages, in navigation order. The router and both navigation bars read this one list. */
export const PAGES: readonly PageLink[] = [
  { path: "/", label: "Overview", icon: GaugeIcon },
  { path: "/devices", label: "Devices", icon: DevicesIcon },
  { path: "/router", label: "Router", icon: ShareNetworkIcon },
  { path: "/wifi", label: "Wi-Fi", icon: WifiHighIcon },
]
