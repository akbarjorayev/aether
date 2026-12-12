import {
  ArrowDownIcon as ArrowDown, ArrowUpIcon as ArrowUp, BookmarkSimpleIcon as BookMarked, BroadcastIcon as Radio,
  CellTowerIcon as RadioTower, CellTowerIcon as SatelliteDish, CpuIcon as Cpu, DeviceMobileIcon as Smartphone,
  FingerprintIcon as Fingerprint, HashIcon as Hash, HouseIcon as House, LightningIcon as Zap,
  ShareNetworkIcon as Router, ShieldCheckIcon as ShieldCheck, WifiHighIcon as Wifi, WifiSlashIcon as WifiOff,
} from "@phosphor-icons/react"

import { RadialMeter } from "@/components/radial-meter"
import { SectionError } from "@/components/section-error"
import { Stat } from "@/components/stat"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { CardHeading } from "@/components/card-heading"
import { Card, CardAction, CardContent, CardHeader } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { InfoButton } from "@/features/guide/info-button"
import { signalQuality, WIFI_GENERATIONS, type CurrentLink } from "@/lib/format"

interface LinkCardProps {
  link: CurrentLink
  loaded: boolean
  error: string | null
}

export function LinkCard({ link, loaded, error }: LinkCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardHeading icon={Wifi} title="Connection" />
        <CardAction><InfoButton topic="link" /></CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <SectionError message={error} />}
        {!loaded && !error && <Skeleton className="h-52 w-full" />}
        {loaded && (link.wifi ? <Connected link={link} /> : <NotConnected link={link} />)}
        {link.wifi?.phone_hotspot_hint && (
          <Alert><Smartphone /><AlertDescription>{link.wifi.phone_hotspot_hint}</AlertDescription></Alert>
        )}
        {link.hosting && (
          <Alert>
            <RadioTower />
            <AlertDescription>This PC is sharing a Mobile Hotspot ({link.hosting.ip}). Its guests appear in Devices.</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  )
}

function Connected({ link: { wifi, iface } }: { link: CurrentLink }) {
  if (!wifi) return null
  const signal = wifi.signal_percent ?? 0
  const generation = wifi.radio_type ? WIFI_GENERATIONS[wifi.radio_type] : null
  return (
    <div className="grid items-center gap-6 md:grid-cols-[200px_1fr]">
      <div>
        <RadialMeter fraction={signal / 100} value={`${signal}%`} caption={signalQuality(signal)} />
        <p className="text-center text-sm text-muted-foreground">{wifi.rssi_dbm} dBm</p>
      </div>
      <div className="min-w-0 space-y-4">
        <div className="space-y-2">
          <h2 className="truncate text-2xl font-semibold tracking-tight">{wifi.ssid}</h2>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary"><Radio />{wifi.band}</Badge>
            <Badge variant="secondary"><Hash />Channel {wifi.channel}</Badge>
            {generation && <Badge variant="secondary"><Zap />{generation}</Badge>}
            <Badge variant="secondary"><ShieldCheck />{wifi.authentication}</Badge>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Stat icon={ArrowDown} label="Link download" value={wifi.receive_mbps} unit="Mbps" />
          <Stat icon={ArrowUp} label="Link upload" value={wifi.transmit_mbps} unit="Mbps" />
          <Stat icon={House} label="Your IP" value={iface && `${iface.ip}/${iface.prefix_length}`} copy={iface?.ip} />
          <Stat icon={Router} label="Router" value={iface?.gateway} copy={iface?.gateway} />
          <Stat icon={BookMarked} label="DNS" value={iface?.dns_servers.join(", ")} copy={iface?.dns_servers.join(", ")} />
          <Stat icon={SatelliteDish} label="BSSID" value={wifi.bssid} copy={wifi.bssid} />
          <Stat icon={Fingerprint} label="Your MAC" value={wifi.adapter_mac} copy={wifi.adapter_mac} />
          <Stat icon={Cpu} label="Adapter" value={wifi.adapter_description} />
          <Stat icon={ShieldCheck} label="Encryption" value={wifi.cipher} />
        </div>
      </div>
    </div>
  )
}

function NotConnected({ link: { iface } }: { link: CurrentLink }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><WifiOff /></EmptyMedia>
        <EmptyTitle>Not on Wi-Fi</EmptyTitle>
        <EmptyDescription>{iface ? `Connected by cable via ${iface.alias} (${iface.ip}).` : "This PC isn't connected to any network."}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
