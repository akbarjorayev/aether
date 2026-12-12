import { BroadcastIcon as Radio, ChartBarIcon as ChartColumn, CheckIcon as Check, MapPinIcon as MapPin } from "@phosphor-icons/react"
import { Bar, BarChart, CartesianGrid, Cell, XAxis } from "recharts"

import { Badge } from "@/components/ui/badge"
import { CardHeading } from "@/components/card-heading"
import { Card, CardAction, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { InfoButton } from "@/features/guide/info-button"
import { channelCrowding, fiveGhzChannels } from "@/features/wifi/channels"
import type { NearbyNetwork, WifiConnection } from "@/lib/types"

const chartConfig = { score: { label: "Crowding", color: "var(--chart-2)" } } satisfies ChartConfig

export function ChannelsCard({ networks, wifi }: { networks: NearbyNetwork[] | null; wifi: WifiConnection | null }) {
  const crowding = networks ? channelCrowding(networks, wifi?.ssid) : null
  const ownChannel = wifi?.band?.startsWith("2.4") ? wifi.channel : null
  const fiveGhz = networks ? fiveGhzChannels(networks) : []

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={ChartColumn} title="Channels" />
        <CardAction><InfoButton topic="channels" /></CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {!crowding ? <Skeleton className="h-40 w-full" /> : (
          <>
            <div className="flex flex-wrap gap-2">
              <Badge><Check />Best: channel {crowding.best}</Badge>
              {wifi?.channel != null && <Badge variant="outline"><MapPin />You: {wifi.band} · ch {wifi.channel}</Badge>}
            </div>
            {crowding.rows.every((row) => row.score === 0) ? (
              <Empty className="h-40">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><Radio /></EmptyMedia>
                  <EmptyTitle>No other 2.4 GHz networks nearby</EmptyTitle>
                  <EmptyDescription>Every channel is free right now.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
            <ChartContainer config={chartConfig} className="h-40 w-full">
              <BarChart data={crowding.rows}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="channel" tickLine={false} axisLine={false} interval={0} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, payload) => `Channel ${payload?.[0]?.payload?.channel} · ${payload?.[0]?.payload?.networks} network(s) on it`} />} />
                <Bar dataKey="score" radius={4} minPointSize={2}>
                  {crowding.rows.map(({ channel }) => (
                    <Cell key={channel} fill={channel === crowding.best || channel === ownChannel ? "var(--primary)" : "var(--color-score)"} />
                  ))}
                </Bar>
              </BarChart>
            </ChartContainer>
            )}
          </>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>5 GHz:</span>
        {fiveGhz.length ? fiveGhz.map(([channel, count]) => <Badge key={channel} variant="outline">ch {channel} ×{count}</Badge>) : <span>none heard</span>}
      </CardFooter>
    </Card>
  )
}
