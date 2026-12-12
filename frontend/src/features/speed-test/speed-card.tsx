import {
  ArrowDownIcon, ArrowUpIcon, GaugeIcon, HardDrivesIcon, MapPinIcon, TimerIcon, type Icon,
} from "@phosphor-icons/react"

import { CardHeading } from "@/components/card-heading"
import { SectionError } from "@/components/section-error"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { InfoButton } from "@/features/guide/info-button"
import { scaleFraction } from "@/features/speed-test/speed-scale"
import { Speedometer } from "@/features/speed-test/speedometer"
import { countryName, formatMbps, formatMs } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { SpeedPhase, SpeedTestState } from "@/lib/types"

const PHASE_LABELS: Record<SpeedPhase, string> = {
  idle: "Ready", latency: "Measuring ping", download: "Downloading", upload: "Uploading", done: "Done", error: "Failed",
}

interface SpeedCardProps {
  state: SpeedTestState | null
  error: string | null
  running: boolean
  linkRates: { down: number | null; up: number | null }
  onStart: () => void
}

/** Ping, download and upload along the top; one big Go button that becomes the dial while the test runs. */
export function SpeedCard({ state, error, running, linkRates, onStart }: SpeedCardProps) {
  const phase = state?.phase ?? "idle"
  const live = state?.live_mbps ?? null
  const download = phase === "download" ? live : state?.download_mbps
  const upload = phase === "upload" ? live : state?.upload_mbps

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={GaugeIcon} title="Speed test" />
        <CardAction><InfoButton topic="speed" /></CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 divide-x rounded-lg border">
          <Readout icon={TimerIcon} label="Ping" value={formatMs(state?.latency_ms)} unit="ms" active={phase === "latency"}
            detail={state?.jitter_ms != null ? `jitter ${formatMs(state.jitter_ms)} ms` : undefined} />
          <Readout icon={ArrowDownIcon} label="Download" value={formatMbps(download)} unit="Mbps" active={phase === "download"} />
          <Readout icon={ArrowUpIcon} label="Upload" value={formatMbps(upload)} unit="Mbps" active={phase === "upload"} />
        </div>

        <div className="flex min-h-56 flex-col items-center justify-center gap-1">
          {running ? (
            <>
              <Speedometer
                fraction={phase === "latency" ? 0 : scaleFraction(live ?? 0)}
                value={phase === "latency" ? formatMs(state?.latency_ms) : formatMbps(live)}
                unit={phase === "latency" ? "ms" : "Mbps"}
              />
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {PHASE_LABELS[phase]} · {Math.round((state?.progress ?? 0) * 100)}%
              </p>
            </>
          ) : (
            <GoButton again={phase === "done" || phase === "error"} onClick={onStart} />
          )}
        </div>

        {(error || state?.error) && <SectionError title="Speed test failed" message={error ?? state?.error ?? ""} />}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span>Wi-Fi link: {linkRates.down ?? "—"} ↓ / {linkRates.up ?? "—"} ↑ Mbps</span>
        {state?.server && <Badge variant="outline"><HardDrivesIcon />{state.server}</Badge>}
        {state?.country && <Badge variant="outline"><MapPinIcon />{countryName(state.country)}</Badge>}
      </CardFooter>
    </Card>
  )
}

interface ReadoutProps {
  icon: Icon
  label: string
  value: string
  unit: string
  active: boolean
  detail?: string
}

/** One of the three numbers on top. The one being measured right now turns navy. */
function Readout({ icon: Glyph, label, value, unit, active, detail }: ReadoutProps) {
  return (
    <div role="group" aria-label={label} data-active={active} className="min-w-0 px-2 py-2.5 text-center">
      <p className={cn("flex items-center justify-center gap-1 text-xs text-muted-foreground transition-colors", active && "text-navy")}>
        <Glyph weight={active ? "bold" : "regular"} className="size-3.5" aria-hidden />{label}
      </p>
      <p className={cn("mt-0.5 text-xl font-semibold tracking-tight transition-colors sm:text-2xl", active && "text-navy")}>{value}</p>
      {/* Unit (and jitter) on their own line: the card can be a third of the page wide, and numbers must never truncate. */}
      <p className="truncate text-[11px] text-muted-foreground">{detail ? `${unit}, ${detail}` : unit}</p>
    </div>
  )
}

function GoButton({ again, onClick }: { again: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={again ? "Run the speed test again" : "Start speed test"}
      className="relative flex size-40 cursor-pointer items-center justify-center rounded-full border-2 border-navy text-navy transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.3,1.3,0.5,1)] outline-none hover:scale-[1.04] hover:bg-accent focus-visible:ring-4 focus-visible:ring-ring/40 active:scale-95 motion-reduce:transition-none"
    >
      {/* A second, fainter ring makes it read as a dial waiting to start, not just a round button. */}
      <span aria-hidden className="absolute -inset-2.5 rounded-full border border-navy/25" />
      <span className={cn("font-semibold tracking-tight", again ? "text-3xl" : "text-5xl")}>{again ? "Again" : "Go"}</span>
    </button>
  )
}
