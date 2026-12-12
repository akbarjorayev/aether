import {
  CpuIcon as Cpu,
  DeviceMobileIcon as Smartphone,
  DownloadSimpleIcon as Download,
  FingerprintIcon as Fingerprint,
  LaptopIcon as Laptop,
  MagnifyingGlassIcon as Search,
  MagnifyingGlassMinusIcon as SearchX,
  MoonIcon as Moon,
  NetworkIcon as Network,
  SparkleIcon as Sparkles,
  StackIcon as Layers,
} from "@phosphor-icons/react"
import { useMemo, useState } from "react"

import { RowButton } from "@/components/row-button"
import { SectionError } from "@/components/section-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardHeading } from "@/components/card-heading"
import { SegmentedControl, type SegmentOption } from "@/components/segmented-control"
import { Card, CardAction, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { classifyDevice, deviceName, type DeviceKind } from "@/features/devices/kinds"
import { InfoButton } from "@/features/guide/info-button"
import { formatReply, formatTime } from "@/lib/format"
import type { Device, DeviceScan } from "@/lib/types"

type Filter = "all" | Exclude<DeviceKind, "router">

const FILTERS: readonly SegmentOption<Filter>[] = [
  { value: "all", label: "All", icon: Layers },
  { value: "phone", label: "Phones & tablets", icon: Smartphone },
  { value: "pc", label: "Computers", icon: Laptop },
  { value: "other", label: "Other devices", icon: Cpu },
]

function exportScan(devices: Device[]) {
  const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), devices }, null, 2)], { type: "application/json" })
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = `aether-devices-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`
  link.click()
  URL.revokeObjectURL(link.href)
}

const NO_DEVICES: Device[] = [] // one shared list, so the filter below isn't redone on every render

interface DevicesCardProps {
  scan: DeviceScan | null
  error: string | null
  freshMacs: Set<string>
  onSelect: (device: Device) => void
}

export function DevicesCard({ scan, error, freshMacs, onSelect }: DevicesCardProps) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const devices = scan?.devices ?? NO_DEVICES

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return devices.filter((device) => {
      const { kind } = classifyDevice(device)
      const matchesKind = filter === "all" || kind === filter
      const haystack = `${deviceName(device)} ${device.ip} ${device.mac} ${device.vendor ?? ""}`.toLowerCase()
      return matchesKind && (!needle || haystack.includes(needle))
    })
  }, [devices, filter, query])

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={Network} title="Devices" count={devices.length} />
        <CardAction className="flex gap-1">
          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" size="icon-sm" onClick={() => exportScan(devices)} disabled={!devices.length} aria-label="Export" />}>
              <Download />
            </TooltipTrigger>
            <TooltipContent>Export scan (JSON)</TooltipContent>
          </Tooltip>
          <InfoButton topic="devices" />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, IP, MAC, maker…" className="pl-8" />
          </div>
          <SegmentedControl label="Show" value={filter} options={FILTERS} onChange={setFilter} className="self-center" />
        </div>

        {error && <SectionError title="Scan failed" message={error} />}
        {!scan && !error && <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}
        {scan && (visible.length ? (
          <ScrollArea className="h-[420px] rounded-lg border">
            <div className="pr-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>IP</TableHead>
                  <TableHead className="hidden lg:table-cell">Maker</TableHead>
                  <TableHead className="text-right">Reply</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((device) => <DeviceRow key={device.mac} device={device} isNew={freshMacs.has(device.mac)} onSelect={onSelect} />)}
              </TableBody>
            </Table>
          </div>
          </ScrollArea>
        ) : (
          <Empty><EmptyHeader><EmptyMedia variant="icon"><SearchX /></EmptyMedia><EmptyTitle>Nothing matches</EmptyTitle></EmptyHeader></Empty>
        ))}
      </CardContent>
      {scan && (
        <CardFooter className="text-xs text-muted-foreground">
          Last scan {formatTime(scan.scanned_at)}{scan.vendor_db_ready ? "" : " · maker list still downloading"}
        </CardFooter>
      )}
    </Card>
  )
}

function DeviceRow({ device, isNew, onSelect }: { device: Device; isNew: boolean; onSelect: (device: Device) => void }) {
  const { icon: Icon, label } = classifyDevice(device)
  return (
    <TableRow className="cursor-pointer" onClick={() => onSelect(device)}>
      <TableCell>
        <div className="flex items-center gap-3">
          <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <RowButton className="max-w-40">{deviceName(device)}</RowButton>
              {isNew && <Badge><Sparkles />New</Badge>}
              {device.private_mac && <Fingerprint className="size-3.5 text-muted-foreground" aria-label="Private MAC" />}
            </div>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        </div>
      </TableCell>
      <TableCell className="font-mono text-xs">{device.ip}</TableCell>
      <TableCell className="hidden max-w-48 truncate text-muted-foreground lg:table-cell">
        {device.vendor ?? (device.private_mac ? "Hidden" : "Unknown")}
      </TableCell>
      <TableCell className="text-right">
        {device.online
          ? <Badge variant="outline" className="tabular-nums">{formatReply(device.latency_ms)}</Badge>
          : <Badge variant="secondary"><Moon />Asleep</Badge>}
      </TableCell>
    </TableRow>
  )
}
