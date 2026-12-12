import {
  BroadcastIcon as Radio,
  CircleNotchIcon as Spinner,
  ClockIcon as Clock,
  FactoryIcon as Factory,
  FingerprintIcon as Fingerprint,
  HashIcon as Hash,
  MoonIcon as Moon,
  NetworkIcon as Network,
  RecordIcon as CircleDot,
  TagIcon as Tag,
  TimerIcon as Timer,
} from "@phosphor-icons/react"
import { Bar, BarChart, XAxis } from "recharts"

import { ExplainedField } from "@/components/explained-field"
import { SectionError } from "@/components/section-error"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { classifyDevice, deviceName } from "@/features/devices/kinds"
import { usePing } from "@/features/devices/use-ping"
import type { Sighting } from "@/features/network-scan/sightings"
import { formatMs, formatReply } from "@/lib/format"
import type { Device } from "@/lib/types"
import { useRetained } from "@/lib/use-retained"

const pingChartConfig = { ms: { label: "Reply", color: "var(--chart-2)" } } satisfies ChartConfig

interface DeviceSheetProps {
  device: Device | null
  sighting: Sighting | null
  scanCount: number
  onClose: () => void
  onPinged: (message: string) => void
}

export function DeviceSheet({ device, sighting, scanCount, onClose, onPinged }: DeviceSheetProps) {
  const shown = useRetained(device)
  return (
    <Sheet open={device !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        {shown && <DeviceDetails key={shown.mac} device={shown} sighting={sighting} scanCount={scanCount} onPinged={onPinged} />}
      </SheetContent>
    </Sheet>
  )
}

function DeviceDetails({ device, sighting, scanCount, onPinged }: Omit<DeviceSheetProps, "device" | "onClose"> & { device: Device }) {
  const { icon: Icon, label } = classifyDevice(device)
  const name = deviceName(device)

  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          <Icon weight="duotone" className="size-8 shrink-0 text-navy" aria-hidden />
          <div className="min-w-0">
            <SheetTitle className="truncate">{name}</SheetTitle>
            <SheetDescription>{label}</SheetDescription>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-2">
          {device.online ? <Badge><CircleDot />Online</Badge> : <Badge variant="secondary"><Moon />Asleep</Badge>}
          {device.private_mac && <Badge variant="outline"><Fingerprint />Private MAC</Badge>}
        </div>
      </SheetHeader>
      {/* Only the details scroll; the name and close button stay put. */}
      <ScrollArea className="min-h-0 flex-1">
      <div className="space-y-4 px-4 pb-6">
        {device.role !== "this-pc" && <PingPanel device={device} onPinged={onPinged} />}
        <Separator />
        <div className="space-y-2">
          <ExplainedField icon={Tag} label="Name" value={device.hostname ?? "Not announced"}
            explain="The name the device gave your router. Phones usually use their model or owner's name; some devices don't share one." />
          <ExplainedField icon={Hash} label="IP address" value={device.ip} copy
            explain="Its address inside your home network, like a room number. The router hands these out and they can change after a restart." />
          <ExplainedField icon={Fingerprint} label="MAC address" value={device.mac} copy
            explain={device.private_mac
              ? "Hardware ID of its Wi-Fi chip. This one is private (randomized): modern phones invent a fake one per network for privacy, so the maker can't be looked up."
              : "Hardware ID built into its network chip. The first half identifies the company that made the chip."} />
          <ExplainedField icon={Factory} label="Maker" value={device.vendor ?? (device.private_mac ? "Hidden (private MAC)" : "Unknown")}
            explain="Looked up from the first half of the MAC in the public manufacturer registry. It names the chip maker, which is often but not always the brand." />
          <ExplainedField icon={Icon} label="Type (guess)" value={label}
            explain="Guessed from the name and maker. It can be wrong; Aether never connects to the device to check." />
          <ExplainedField icon={Timer} label="Response time" value={device.online ? formatReply(device.latency_ms) : "No answer"}
            explain="How long it took to reply during the scan. Under 10 ms is snappy; phones saving battery often take 50–300 ms or ignore pings." />
          <ExplainedField icon={Network} label="Network" value={device.network}
            explain="Which of this PC's connections it was found on (your Wi-Fi, or this PC's own hotspot)." />
          <ExplainedField icon={Clock} label="First seen" value={sighting ? sighting.firstSeen.toLocaleTimeString() : "—"}
            explain={`When it first showed up since you opened Aether. Seen in ${sighting?.count ?? 0} of ${scanCount} scan(s).`} />
        </div>
      </div>
      </ScrollArea>
    </>
  )
}


function PingPanel({ device, onPinged }: { device: Device; onPinged: (message: string) => void }) {
  const { result, error, busy, ping } = usePing(onPinged)
  const bars = result ? Array.from({ length: result.sent }, (_, i) => ({ reply: `#${i + 1}`, ms: result.times_ms[i] ?? 0 })) : []

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center gap-3">
        <Button onClick={() => ping(device.ip)} disabled={busy} size="sm">{busy ? <Spinner className="animate-spin" /> : <Radio />}Ping ×4</Button>
        <p className="text-xs text-muted-foreground">Sends 4 tiny "are you there?" messages and times the answers.</p>
      </div>
      {error && <SectionError title="Ping failed" message={error} />}
      {result && (
        <>
          <ChartContainer config={pingChartConfig} className="h-24 w-full">
            <BarChart data={bars}>
              <XAxis dataKey="reply" tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent hideLabel />} />
              <Bar dataKey="ms" fill="var(--color-ms)" radius={4} />
            </BarChart>
          </ChartContainer>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">Min {formatMs(result.min_ms)} ms</Badge>
            <Badge variant="outline">Avg {formatMs(result.average_ms)} ms</Badge>
            <Badge variant="outline">Max {formatMs(result.max_ms)} ms</Badge>
            <Badge variant={result.loss_percent ? "destructive" : "outline"}>{result.loss_percent}% lost</Badge>
          </div>
        </>
      )}
    </div>
  )
}
