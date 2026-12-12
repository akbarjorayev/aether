import {
  ArrowDownIcon as ArrowDown, ArrowUpIcon as ArrowUp, PauseIcon as Pause, PlayIcon as Play, PulseIcon as Activity,
  WaveformIcon as AudioWaveform,
} from "@phosphor-icons/react"
import { useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { SectionError } from "@/components/section-error"
import { Button } from "@/components/ui/button"
import { CardHeading } from "@/components/card-heading"
import { Card, CardAction, CardContent, CardHeader } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { InfoButton } from "@/features/guide/info-button"
import { useSignalHistory } from "@/features/overview/use-signal-history"

const chartConfig = { signal: { label: "Signal %", color: "var(--chart-2)" } } satisfies ChartConfig

function Figure({ icon: Icon, label, value, unit }: { icon: typeof Activity; label: string; value: number | null | undefined; unit: string }) {
  return (
    <div className="p-2">
      <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground"><Icon className="size-3" />{label}</p>
      <p className="text-sm font-medium tabular-nums">{value ?? "—"} <span className="text-xs font-normal text-muted-foreground">{unit}</span></p>
    </div>
  )
}

export function SignalCard() {
  const [live, setLive] = useState(true)
  const { samples, current, error } = useSignalHistory(live)

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={Activity} title="Live signal" />
        <CardAction className="flex gap-1">
          <Tooltip>
            <TooltipTrigger render={<Button variant="ghost" size="icon-sm" onClick={() => setLive(!live)} aria-label={live ? "Pause" : "Resume"} />}>
              {live ? <Pause /> : <Play />}
            </TooltipTrigger>
            <TooltipContent>{live ? "Pause" : "Resume"}</TooltipContent>
          </Tooltip>
          <InfoButton topic="signal" />
        </CardAction>
      </CardHeader>
      {/* The chart takes whatever height its row gives the card, so there's no empty band under it. */}
      <CardContent className="flex flex-1 flex-col gap-3">
        {error && <SectionError message={error} />}
        <ChartContainer config={chartConfig} className="aspect-auto min-h-40 w-full flex-1">
          <AreaChart data={samples} margin={{ left: -24, right: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="time" hide />
            <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <defs>
              {/* Fades toward the axis so a steady signal reads as a line with a soft shadow, not a solid block. */}
              <linearGradient id="signal-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-signal)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--color-signal)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area dataKey="signal" type="monotone" fill="url(#signal-fill)" stroke="var(--color-signal)" strokeWidth={2} isAnimationActive={false} connectNulls />
          </AreaChart>
        </ChartContainer>
        <div className="grid grid-cols-3 divide-x rounded-lg border text-center">
          <Figure icon={AudioWaveform} label="RSSI" value={current?.rssi_dbm} unit="dBm" />
          <Figure icon={ArrowDown} label="Link down" value={current?.receive_mbps} unit="Mbps" />
          <Figure icon={ArrowUp} label="Link up" value={current?.transmit_mbps} unit="Mbps" />
        </div>
      </CardContent>
    </Card>
  )
}
