import { TargetIcon as RadarIcon } from "@phosphor-icons/react"
import { useEffect, useMemo, useRef } from "react"

import { CardHeading } from "@/components/card-heading"
import { Card, CardAction, CardContent, CardHeader } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { classifyDevice, deviceName } from "@/features/devices/kinds"
import { InfoButton } from "@/features/guide/info-button"
import { formatReply } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Device } from "@/lib/types"

const TAU = Math.PI * 2
const IDLE_SPEED = 0.9 // radians per second
const SCAN_SPEED = 2.6
const AFTERGLOW = 1.4 // radians: how quickly a blip dims after the beam passes
const INNER = 0.27 // radius share for the fastest responders (leaves room for the hub)
const OUTER = 0.86 // radius share for devices that didn't answer
const SLOWEST_MS = 400
const LATENCY_RINGS_MS = [1, 10, 100]
const BEAM_SLICES = 8
const BEAM_DEGREES = 48

/** Share of the radius for a response time, on a log scale so 1 ms and 100 ms are both readable. */
export function radiusFor(latencyMs: number | null) {
  if (latencyMs == null) return OUTER
  const position = Math.log10(1 + Math.max(0, latencyMs)) / Math.log10(1 + SLOWEST_MS)
  return INNER + (OUTER - 0.08 - INNER) * Math.min(1, position)
}

interface Placement {
  device: Device
  angle: number
  radius: number
}

function placeDevices(devices: Device[]): Placement[] {
  const hub = devices.find((d) => d.role === "router") ?? devices.find((d) => d.role === "this-pc")
  const orbiting = devices.filter((d) => d !== hub)
  return devices.map((device) => {
    const slot = orbiting.indexOf(device)
    if (slot < 0) return { device, angle: 0, radius: 0 }
    return {
      device,
      angle: (slot / orbiting.length) * TAU - Math.PI / 2 + 0.35,
      radius: radiusFor(device.online ? device.latency_ms : null),
    }
  })
}

function wedge(fromDeg: number, toDeg: number) {
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180
    return `${50 + 49 * Math.cos(rad)} ${50 + 49 * Math.sin(rad)}`
  }
  return `M 50 50 L ${point(fromDeg)} A 49 49 0 0 1 ${point(toDeg)} Z`
}

interface RadarCardProps {
  devices: Device[]
  freshMacs: Set<string>
  scanning: boolean
  onSelect: (device: Device) => void
}

export function RadarCard({ devices, freshMacs, scanning, onSelect }: RadarCardProps) {
  const placements = useMemo(() => placeDevices(devices), [devices])
  const beam = useRef<SVGGElement>(null)
  const blips = useRef(new Map<string, HTMLElement>())
  const scanningRef = useRef(scanning)
  scanningRef.current = scanning

  useEffect(() => {
    let angle = -Math.PI / 2
    let speed = IDLE_SPEED
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const seconds = Math.min(0.1, (now - last) / 1000)
      last = now
      speed += ((scanningRef.current ? SCAN_SPEED : IDLE_SPEED) - speed) * Math.min(1, seconds * 3)
      angle = (angle + speed * seconds) % TAU
      beam.current?.setAttribute("transform", `rotate(${(angle * 180) / Math.PI} 50 50)`)
      for (const { device, angle: blipAngle, radius } of placements) {
        const element = blips.current.get(device.mac)
        if (!element || !device.online) continue
        const sinceBeam = (((angle - blipAngle) % TAU) + TAU) % TAU
        const heat = radius === 0 ? 1 : Math.exp(-sinceBeam / AFTERGLOW)
        element.style.opacity = String(0.45 + 0.55 * heat)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [placements])

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={RadarIcon} title="Radar" />
        <CardAction><InfoButton topic="radar" /></CardAction>
      </CardHeader>
      <CardContent>
        <div className="relative mx-auto aspect-square w-full max-w-md">
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full text-muted-foreground">
            <circle cx="50" cy="50" r="49" className="fill-muted/40 stroke-border" strokeWidth="0.4" />
            <line x1="1" y1="50" x2="99" y2="50" className="stroke-border" strokeWidth="0.3" strokeDasharray="1 1.5" />
            <line x1="50" y1="1" x2="50" y2="99" className="stroke-border" strokeWidth="0.3" strokeDasharray="1 1.5" />
            {LATENCY_RINGS_MS.map((ms) => (
              <g key={ms}>
                <circle cx="50" cy="50" r={radiusFor(ms) * 49} fill="none" className="stroke-border" strokeWidth="0.35" />
                <text x="51" y={50 - radiusFor(ms) * 49 - 0.8} fontSize="2.6" fill="currentColor">{ms} ms</text>
              </g>
            ))}
            <circle cx="50" cy="50" r={OUTER * 49} fill="none" className="stroke-border" strokeWidth="0.35" strokeDasharray="0.6 1.2" />
            <g ref={beam} className="text-foreground">
              {Array.from({ length: BEAM_SLICES }, (_, i) => {
                const step = BEAM_DEGREES / BEAM_SLICES
                return <path key={i} d={wedge(-BEAM_DEGREES + i * step, -BEAM_DEGREES + (i + 1) * step + 0.3)} fill="currentColor" opacity={((i + 1) / BEAM_SLICES) * (scanning ? 0.16 : 0.1)} />
              })}
              <line x1="50" y1="50" x2="99" y2="50" stroke="currentColor" strokeWidth="0.5" opacity="0.7" />
            </g>
          </svg>

          {placements.map(({ device, angle, radius }) => {
            const { icon: Icon } = classifyDevice(device)
            const hub = radius === 0
            const name = deviceName(device)
            return (
              <Tooltip key={device.mac}>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      ref={(element) => { if (element) blips.current.set(device.mac, element); else blips.current.delete(device.mac) }}
                      onClick={() => onSelect(device)}
                      aria-label={name}
                      className={cn(
                        "absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border bg-background shadow-sm transition-transform hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                        hub ? "size-11 bg-primary text-primary-foreground" : "size-8",
                        device.role === "this-pc" && "border-primary",
                        !device.online && "opacity-40",
                        freshMacs.has(device.mac) && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                      )}
                      style={{ left: `${50 + radius * 50 * Math.cos(angle)}%`, top: `${50 + radius * 50 * Math.sin(angle)}%` }}
                    />
                  }
                >
                  <Icon className={hub ? "size-5" : "size-4"} />
                  <span className="pointer-events-none absolute top-full mt-1 max-w-28 truncate text-[10px] text-muted-foreground">{name}</span>
                </TooltipTrigger>
                <TooltipContent>
                  {name} · {device.ip} · {device.online ? formatReply(device.latency_ms) : "asleep"}
                </TooltipContent>
              </Tooltip>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
