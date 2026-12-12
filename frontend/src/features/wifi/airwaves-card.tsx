import {
  BinaryIcon as Binary, BroadcastIcon as Radio, CellSignalHighIcon as Signal, CellTowerIcon as SatelliteDish,
  FingerprintIcon as Fingerprint, GitForkIcon as GitFork, LightningIcon as Zap, LockIcon as Lock, LockOpenIcon as LockOpen,
  MapPinIcon as MapPin, ShieldCheckIcon as ShieldCheck, UsersIcon as Users,
} from "@phosphor-icons/react"
import { useState } from "react"

import { CardHeading } from "@/components/card-heading"
import { ExplainedField } from "@/components/explained-field"
import { SectionError } from "@/components/section-error"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { InfoButton } from "@/features/guide/info-button"
import { WIFI_GENERATIONS } from "@/lib/format"
import type { AccessPoint, NearbyNetwork } from "@/lib/types"
import { useRetained } from "@/lib/use-retained"

const isOpen = (network: NearbyNetwork) => /open/i.test(network.authentication ?? "")
const strongest = (network: NearbyNetwork): AccessPoint | undefined =>
  [...network.access_points].sort((a, b) => (b.signal_percent ?? 0) - (a.signal_percent ?? 0))[0]

interface AirwavesCardProps {
  networks: NearbyNetwork[] | null
  error: string | null
  ownSsid: string | null
}

export function AirwavesCard({ networks, error, ownSsid }: AirwavesCardProps) {
  const [selected, setSelected] = useState<NearbyNetwork | null>(null)

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={SatelliteDish} title="Airwaves" count={networks?.length} />
        <CardAction><InfoButton topic="airwaves" /></CardAction>
      </CardHeader>
      <CardContent>
        {error && <SectionError title="Can't scan the airwaves" message={error} />}
        {!networks && !error && <Skeleton className="h-48 w-full" />}
        {networks && (
          <ScrollArea className="h-80 rounded-lg border">
            <div className="pr-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Network</TableHead>
                  <TableHead className="w-40">Signal</TableHead>
                  <TableHead>Band · ch</TableHead>
                  <TableHead>Security</TableHead>
                  <TableHead className="text-right">Clients</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {networks.map((network, index) => {
                  const ap = strongest(network)
                  const clients = network.access_points.map((a) => a.connected_stations).filter((n): n is number => n != null)
                  return (
                    <TableRow key={`${network.ssid}-${index}`} className="cursor-pointer" onClick={() => setSelected(network)}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className={network.ssid ? "max-w-56 truncate font-medium" : "text-muted-foreground italic"}>{network.ssid || "Hidden network"}</span>
                          {network.ssid && network.ssid === ownSsid && <Badge><MapPin />You</Badge>}
                          {network.access_points.length > 1 && <Badge variant="outline"><GitFork />{network.access_points.length}</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={ap?.signal_percent ?? 0} className="w-20" />
                          <span className="text-xs tabular-nums text-muted-foreground">{ap?.signal_percent ?? "?"}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{ap?.band ?? "?"} · {ap?.channel ?? "?"}</TableCell>
                      <TableCell>
                        <Badge variant={isOpen(network) ? "destructive" : "secondary"}>
                          {isOpen(network) ? <LockOpen /> : <Lock />}{(network.authentication ?? "?").replace("-Personal", "")}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{clients.length ? clients.reduce((a, b) => a + b, 0) : "—"}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          </ScrollArea>
        )}
      </CardContent>
      <NetworkSheet network={selected} onClose={() => setSelected(null)} />
    </Card>
  )
}

function NetworkSheet({ network: selected, onClose }: { network: NearbyNetwork | null; onClose: () => void }) {
  const network = useRetained(selected)
  return (
    <Sheet open={selected !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        {network && (
          <>
            <SheetHeader>
              <SheetTitle>{network.ssid || "Hidden network"}</SheetTitle>
              <SheetDescription>{[network.authentication, network.encryption].filter(Boolean).join(" · ")}</SheetDescription>
            </SheetHeader>
            <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-2 px-4 pb-6">
              <ExplainedField icon={ShieldCheck} label="Security" value={network.authentication ?? "?"}
                explain={isOpen(network)
                  ? "Open network: anyone can join and nearby people can see unencrypted traffic. Avoid logging in to things here."
                  : "A password is required and the traffic in the air is encrypted. WPA3 is the newer, stronger version of WPA2."} />
              <ExplainedField icon={Binary} label="Encryption" value={network.encryption ?? "?"} explain="The scrambling method. CCMP (AES) and GCMP are both strong." />
              {network.access_points.map((ap, index) => (
                <div key={ap.bssid} className="space-y-2 pt-3">
                  <p className="text-sm font-medium">Access point {index + 1}</p>
                  <ExplainedField icon={Fingerprint} label="BSSID" value={ap.bssid} copy
                    explain="The hardware ID of this radio. One router or mesh system can broadcast the same name from several radios." />
                  <ExplainedField icon={Signal} label="Signal" value={`${ap.signal_percent ?? "?"}%`} explain="How loudly you hear it here. Over 60% is solid; under 30% is barely usable." />
                  <ExplainedField icon={Radio} label="Band · channel" value={`${ap.band ?? "?"} · ch ${ap.channel ?? "?"}`}
                    explain="2.4 GHz reaches further through walls; 5 GHz is faster but shorter-range. The channel is its lane in that band." />
                  <ExplainedField icon={Zap} label="Standard" value={ap.radio_type ? `${WIFI_GENERATIONS[ap.radio_type] ?? ""} (${ap.radio_type})` : "?"}
                    explain="The Wi-Fi generation. Higher numbers are newer and faster." />
                  {ap.connected_stations != null && (
                    <ExplainedField icon={Users} label="Connected devices" value={String(ap.connected_stations)} explain="The router's own count of devices on this radio." />
                  )}
                </div>
              ))}
            </div>
            </ScrollArea>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

