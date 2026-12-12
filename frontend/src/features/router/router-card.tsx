import {
  ArrowDownIcon as ArrowDown, ArrowUpIcon as ArrowUp, CircleNotchIcon as Spinner, ClockCounterClockwiseIcon as History,
  ClockIcon as Clock, CpuIcon as Cpu, ShareNetworkIcon as Router, ShieldCheckIcon as ShieldCheck, SignInIcon as LogIn,
  SignOutIcon as LogOut, XIcon as X,
} from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { RowButton } from "@/components/row-button"
import { SectionError } from "@/components/section-error"
import { Stat } from "@/components/stat"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { CardHeading } from "@/components/card-heading"
import { SegmentedControl } from "@/components/segmented-control"
import { Card, CardAction, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { classifyDevice } from "@/features/devices/kinds"
import { InfoButton } from "@/features/guide/info-button"
import { buildUsageRows, USAGE_RANGES, type UsageRange, type UsageRow } from "@/features/router/usage"
import { useRouter } from "@/features/router/use-router"
import { useUsageHistory } from "@/features/router/use-usage-history"
import { formatBytes, formatDuration, formatRate } from "@/lib/format"
import type { Device, RouterStatus } from "@/lib/types"

const LIVE_SAMPLES = 60 // two minutes of 2-second polls
const BITS_PER_BYTE = 8
const DEFAULT_RANGE: UsageRange = "24h"

const chartConfig = {
  download: { label: "Download", color: "var(--primary)" },
  upload: { label: "Upload", color: "var(--muted-foreground)" },
} satisfies ChartConfig

export function RouterCard({ devices }: { devices: Device[] }) {
  const { state, error, busy, login, logout } = useRouter()
  const info = state?.supported ? state.info : null

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={Router} title="Router traffic">
          {state?.connected && <Badge>Live</Badge>}
          {info && (
            <Badge variant="secondary" className="font-normal">
              {info.name ?? "Your router"}, {info.hardware ?? info.model ?? "Xiaomi"}, firmware {info.firmware ?? "unknown"}
            </Badge>
          )}
        </CardHeading>
        <CardAction className="flex gap-1">
          {state?.connected && <Button variant="ghost" size="sm" onClick={logout} disabled={busy}><LogOut />Log out</Button>}
          <InfoButton topic="router" />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <SectionError message={error} />}
        {!state && !error && <Skeleton className="h-40 w-full" />}
        {state && !state.supported && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><Router /></EmptyMedia>
              <EmptyTitle>Not available on this network</EmptyTitle>
              <EmptyDescription>
                {state.reason}. Router traffic needs a Xiaomi or Redmi router, so it doesn't work on phone hotspots.
                Connect to your home Wi-Fi to use it.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {state?.supported && !state.connected && <LoginForm busy={busy} onLogin={login} />}
        {state?.supported && state.connected && state.status && <Traffic status={state.status} devices={devices} />}
      </CardContent>
      {state?.supported && (
        <CardFooter className="gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" />
          Read-only. Your password is hashed before it's sent to your router and is never saved.
        </CardFooter>
      )}
    </Card>
  )
}

function LoginForm({ busy, onLogin }: { busy: boolean; onLogin: (password: string) => Promise<boolean> }) {
  const [password, setPassword] = useState("")
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (await onLogin(password)) setPassword("")
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <label htmlFor="router-password" className="text-sm font-medium">Router admin password</label>
        <Input id="router-password" type="password" autoComplete="current-password" placeholder="The password you use at 192.168.31.1"
          value={password} onChange={(event) => setPassword(event.target.value)} />
      </div>
      <Button type="submit" disabled={busy || !password}>{busy ? <Spinner className="animate-spin" /> : <LogIn />}Connect</Button>
    </form>
  )
}

interface LivePoint {
  time: string
  download: number
  upload: number
}

function Traffic({ status, devices }: { status: RouterStatus; devices: Device[] }) {
  const [range, setRange] = useState<UsageRange>(DEFAULT_RANGE)
  const [selectedMac, setSelectedMac] = useState<string | null>(null)
  const { history, error } = useUsageHistory(range, selectedMac, true)
  const live = useLiveSamples(status, selectedMac)
  const rows = buildUsageRows(range, status, history, devices)
  const selected = rows.find((row) => row.mac === selectedMac) ?? null
  const largest = Math.max(...rows.map((row) => row.downloaded + row.uploaded), 1)

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={ArrowDown} label="Internet down now" value={formatRate(status.wan_download_bps)} />
        <Stat icon={ArrowUp} label="Internet up now" value={formatRate(status.wan_upload_bps)} />
        <Stat icon={Clock} label="Router uptime" value={formatDuration(status.uptime_seconds)} />
        <Stat icon={Cpu} label="CPU · memory"
          value={`${status.cpu_load_percent ?? "—"}% · ${status.memory_percent ?? "—"}%`} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl label="Time range" value={range} options={USAGE_RANGES} onChange={setRange} />
        {selected && (
          <Badge variant="secondary" className="h-7 gap-1.5 pr-1">
            Showing {selected.name}
            <Button variant="ghost" size="icon-xs" onClick={() => setSelectedMac(null)} aria-label="Show all devices"><X /></Button>
          </Badge>
        )}
      </div>

      {error && <SectionError title="Couldn't load history" message={error} />}
      <UsageChart range={range} live={live} history={history} />

      <ScrollArea className="h-[360px] rounded-lg border">
        <div className="pr-3">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Device</TableHead>
                <TableHead className="text-right">Download</TableHead>
                <TableHead className="text-right">Upload</TableHead>
                <TableHead className="hidden w-40 md:table-cell">Share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <UsageTableRow key={row.mac} row={row} share={(row.downloaded + row.uploaded) / largest} selected={row.mac === selectedMac}
                  onSelect={() => setSelectedMac(row.mac === selectedMac ? null : row.mac)} />
              ))}
            </TableBody>
          </Table>
        </div>
      </ScrollArea>
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <History className="mt-0.5 size-3.5 shrink-0" />
        {range === "live"
          ? "Totals since each device last connected, as counted by the router. Click a device to see only its traffic."
          : `Recorded by Aether every 30 seconds while it's running and logged in${history?.recording_since ? `, since ${new Date(history.recording_since * 1000).toLocaleString()}` : ""}. Click a device to see only its traffic.`}
      </p>
    </div>
  )
}

/** Keeps the last couple of minutes of live speed (whole home, or one device) for the "Live" chart. */
function useLiveSamples(status: RouterStatus, mac: string | null) {
  const [samples, setSamples] = useState<LivePoint[]>([])
  useEffect(() => setSamples([]), [mac])
  useEffect(() => {
    const device = mac ? status.devices.find((d) => d.mac === mac) : null
    const point = {
      time: new Date().toLocaleTimeString([], { hour12: false }),
      download: (device ? device.download_bps : status.wan_download_bps) * BITS_PER_BYTE,
      upload: (device ? device.upload_bps : status.wan_upload_bps) * BITS_PER_BYTE,
    }
    setSamples((previous) => [...previous, point].slice(-LIVE_SAMPLES))
  }, [status, mac])
  return samples
}

function UsageChart({ range, live, history }: { range: UsageRange; live: LivePoint[]; history: ReturnType<typeof useUsageHistory>["history"] }) {
  if (range !== "live" && !history) return <Skeleton className="h-48 w-full" />

  const isLive = range === "live"
  const data = isLive
    ? live
    : history!.timeline.map((point) => ({
        time: new Date(point.time * 1000).toLocaleString([], range === "1h" || range === "24h"
          ? { hour: "2-digit", minute: "2-digit", hour12: false }
          : { month: "short", day: "numeric", hour: "2-digit", hour12: false }),
        download: point.downloaded_bytes,
        upload: point.uploaded_bytes,
      }))

  if (!isLive && !data.length) {
    return (
      <Empty className="h-48 border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><History /></EmptyMedia>
          <EmptyTitle>No history yet</EmptyTitle>
          <EmptyDescription>Aether started recording when you logged in. Check back in a few minutes.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const format = (value: number) => (isLive ? formatRate(value / BITS_PER_BYTE) : formatBytes(value))
  return (
    <ChartContainer config={chartConfig} className="h-48 w-full">
      <AreaChart data={data} margin={{ left: 8, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="time" tickLine={false} axisLine={false} minTickGap={32} />
        <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={format} />
        <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => (
          <span className="flex w-full justify-between gap-4">
            <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label ?? name}</span>
            <span className="font-mono font-medium tabular-nums">{format(Number(value))}</span>
          </span>
        )} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Area dataKey="download" type="monotone" fill="var(--color-download)" fillOpacity={0.25} stroke="var(--color-download)" isAnimationActive={false} />
        <Area dataKey="upload" type="monotone" fill="var(--color-upload)" fillOpacity={0.2} stroke="var(--color-upload)" isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  )
}

function UsageTableRow({ row, share, selected, onSelect }: { row: UsageRow; share: number; selected: boolean; onSelect: () => void }) {
  const { icon: Icon } = row.device ? classifyDevice(row.device) : { icon: Router }
  return (
    <TableRow className="cursor-pointer" data-state={selected ? "selected" : undefined} onClick={onSelect}>
      <TableCell>
        <div className="flex items-center gap-3">
          <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <RowButton className="max-w-56" aria-pressed={selected}>{row.name}</RowButton>
            <p className="font-mono text-xs text-muted-foreground">{row.device?.ip ?? row.mac}{row.online ? "" : " · offline"}</p>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <p className="font-medium tabular-nums">{formatBytes(row.downloaded)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{formatRate(row.downNow)} now</p>
      </TableCell>
      <TableCell className="text-right">
        <p className="font-medium tabular-nums">{formatBytes(row.uploaded)}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{formatRate(row.upNow)} now</p>
      </TableCell>
      <TableCell className="hidden md:table-cell"><Progress value={share * 100} /></TableCell>
    </TableRow>
  )
}
