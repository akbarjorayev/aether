import { useId } from "react"

import {
  dialAngle, dialPoint, scaleFraction, SCALE_TICKS_MBPS, tickLabel, type Point,
} from "@/features/speed-test/speed-scale"

const CENTER: Point = { x: 100, y: 100 }
const RADIUS = 80
const TRACK_WIDTH = 10
const TICK_OUTER = RADIUS - TRACK_WIDTH
const TICK_INNER = TICK_OUTER - 6
const LABEL_RADIUS = TICK_INNER - 10
const NEEDLE_LENGTH = RADIUS - 22
// Needle and fill share one easing: quick out, slow settle, like a real gauge catching up.
const EASE = "700ms cubic-bezier(0.22, 1, 0.36, 1)"
const MOTION = `transform ${EASE}, stroke-dasharray ${EASE}, opacity 200ms`

const start = dialPoint(CENTER, RADIUS, 0)
const end = dialPoint(CENTER, RADIUS, 1)
// The sweep is over 180°, so the arc takes the long way round (large-arc flag 1), clockwise (sweep flag 1).
const ARC = `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 1 1 ${end.x} ${end.y}`

interface SpeedometerProps {
  /** 0..1 along the dial. */
  fraction: number
  value: string
  unit: string
}

/** The speed test's dial: log-scaled ticks, a navy fill and a needle that sweeps to the reading. */
export function Speedometer({ fraction, value, unit }: SpeedometerProps) {
  const clamped = Math.min(1, Math.max(0, fraction))
  const gradientId = useId()

  return (
    <svg viewBox="0 0 200 158" role="img" aria-label={`${value} ${unit}`} className="mx-auto w-full max-w-64">
      <defs>
        {/* Light navy at the slow end deepening to full navy at the fast end. */}
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" style={{ stopColor: "var(--chart-3)" }} />
          <stop offset="100%" style={{ stopColor: "var(--navy)" }} />
        </linearGradient>
      </defs>
      <path d={ARC} fill="none" strokeWidth={TRACK_WIDTH} strokeLinecap="round" className="stroke-muted" />
      <path
        d={ARC}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth={TRACK_WIDTH}
        strokeLinecap="round"
        pathLength={1}
        className="motion-reduce:transition-none"
        // A zero-length dash still draws its round cap as a dot, so an empty dial hides the fill instead.
        style={{ strokeDasharray: `${clamped} 2`, opacity: clamped > 0 ? 1 : 0, transition: MOTION }}
      />

      {SCALE_TICKS_MBPS.map((mbps) => {
        const at = scaleFraction(mbps)
        const outer = dialPoint(CENTER, TICK_OUTER, at)
        const inner = dialPoint(CENTER, TICK_INNER, at)
        const label = dialPoint(CENTER, LABEL_RADIUS, at)
        return (
          <g key={mbps} className="text-muted-foreground">
            <line x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y} stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fill="currentColor" fontSize={8.5}>
              {tickLabel(mbps)}
            </text>
          </g>
        )
      })}

      <g
        data-testid="speedometer-needle"
        className="motion-reduce:transition-none"
        style={{ transform: `rotate(${dialAngle(clamped)}deg)`, transformOrigin: `${CENTER.x}px ${CENTER.y}px`, transition: MOTION }}
      >
        <line x1={CENTER.x} y1={CENTER.y} x2={CENTER.x} y2={CENTER.y - NEEDLE_LENGTH} strokeWidth={3} strokeLinecap="round" className="stroke-foreground" />
      </g>
      <circle cx={CENTER.x} cy={CENTER.y} r={6} className="fill-foreground" />
      <circle cx={CENTER.x} cy={CENTER.y} r={2.5} className="fill-card" />

      <text x={CENTER.x} y={136} textAnchor="middle" className="fill-foreground font-semibold" fontSize={24}>{value}</text>
      <text x={CENTER.x} y={152} textAnchor="middle" className="fill-muted-foreground" fontSize={9}>{unit}</text>
    </svg>
  )
}
