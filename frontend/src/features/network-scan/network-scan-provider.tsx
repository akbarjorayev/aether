import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"

import { useActivityLog } from "@/features/activity-log/activity-log-context"
import { deviceName } from "@/features/devices/kinds"
import { NetworkScanContext, type Loadable, type NetworkScan } from "@/features/network-scan/network-scan-context"
import { SightingTracker } from "@/features/network-scan/sightings"
import { channelCrowding } from "@/features/wifi/channels"
import { api } from "@/lib/api"
import { errorMessage } from "@/lib/errors"
import { countOf, currentLink } from "@/lib/format"
import type { DeviceScan, NearbyNetwork, Overview, PublicInfo, SavedProfileSummary } from "@/lib/types"

const idle = <T,>(): Loadable<T> => ({ data: null, error: null })
const failed = (error: unknown) => <T,>(previous: Loadable<T>): Loadable<T> => ({ ...previous, error: errorMessage(error) })

export function NetworkScanProvider({ children }: { children: ReactNode }) {
  const { write } = useActivityLog()
  const [overview, setOverview] = useState<Loadable<Overview>>(idle)
  const [networks, setNetworks] = useState<Loadable<NearbyNetwork[]>>(idle)
  const [scan, setScan] = useState<Loadable<DeviceScan>>(idle)
  const [profiles, setProfiles] = useState<Loadable<SavedProfileSummary[]>>(idle)
  const [publicInfo, setPublicInfo] = useState<Loadable<PublicInfo>>(idle)
  const [scanning, setScanning] = useState(false)
  const [freshMacs, setFreshMacs] = useState<Set<string>>(() => new Set())
  const [scanCount, setScanCount] = useState(0)
  const sightings = useRef(new SightingTracker())
  const scanInFlight = useRef(false)
  const started = useRef(false)

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.overview()
      setOverview({ data, error: null })
      const { wifi } = currentLink(data)
      write("ok", wifi ? `link ${wifi.ssid} · ${wifi.band} ch ${wifi.channel} · ${wifi.signal_percent}%` : "no Wi-Fi link")
    } catch (error) {
      setOverview(failed(error))
      write("error", `link: ${errorMessage(error)}`)
    }
  }, [write])

  const loadNetworks = useCallback(async () => {
    try {
      const { networks: found } = await api.networks()
      setNetworks({ data: found, error: null })
      write("ok", `airwaves: ${countOf(found.length, "network")} in range`)
    } catch (error) {
      setNetworks(failed(error))
      write("warn", `airwaves: ${errorMessage(error)}`)
    }
  }, [write])

  const loadDevices = useCallback(async () => {
    write("info", "sweeping local subnet…")
    try {
      const data = await api.devices()
      const fresh = sightings.current.record(data.devices.map((device) => device.mac))
      setFreshMacs(fresh)
      setScanCount(sightings.current.scanCount)
      setScan({ data, error: null })
      write("ok", `${countOf(data.devices.length, "device")} found ·${data.devices.filter((d) => !d.online).length} asleep`)
      data.devices.filter((d) => fresh.has(d.mac)).forEach((d) => write("warn", `new device: ${deviceName(d)} (${d.ip})`))
    } catch (error) {
      setScan(failed(error))
      write("error", `scan: ${errorMessage(error)}`)
    }
  }, [write])

  const runScan = useCallback(async () => {
    if (scanInFlight.current) return
    scanInFlight.current = true
    setScanning(true)
    await Promise.allSettled([loadOverview().then(loadNetworks), loadDevices()])
    scanInFlight.current = false
    setScanning(false)
  }, [loadDevices, loadNetworks, loadOverview])

  // Once per session. The guard also stops React's development double-mount from sweeping the network twice.
  useEffect(() => {
    if (started.current) return
    started.current = true
    write("ok", "aether online · read-only")
    api.publicInfo()
      .then((data) => setPublicInfo({ data, error: null }))
      .catch((error: unknown) => setPublicInfo(failed(error)))
    api.profiles()
      .then(({ profiles: saved }) => setProfiles({ data: saved, error: null }))
      .catch((error: unknown) => setProfiles(failed(error)))
    void runScan()
  }, [runScan, write])

  const sightingOf = useCallback((mac: string) => sightings.current.get(mac), [])

  const value = useMemo<NetworkScan>(() => {
    const link = currentLink(overview.data)
    const bestChannel = networks.data ? channelCrowding(networks.data, link.wifi?.ssid).best : null
    return {
      overview, networks, scan, profiles, publicInfo, link, bestChannel,
      scanning, freshMacs, scanCount, runScan, sightingOf,
    }
  }, [overview, networks, scan, profiles, publicInfo, scanning, freshMacs, scanCount, runScan, sightingOf])

  return <NetworkScanContext.Provider value={value}>{children}</NetworkScanContext.Provider>
}
