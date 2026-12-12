/** The speedometer's scale and geometry: pure maths, kept apart from the SVG that draws it. */

export const SCALE_MAX_MBPS = 1000
export const SCALE_TICKS_MBPS = [0, 1, 5, 10, 50, 100, 250, 500, 1000] as const
export const GAUGE_SWEEP_DEGREES = 240

export interface Point {
  x: number
  y: number
}

/** 0..1 along the dial. Logarithmic, so 5 Mbps and 500 Mbps both move the needle visibly. */
export function scaleFraction(mbps: number): number {
  const fraction = Math.log10(1 + Math.max(0, mbps)) / Math.log10(1 + SCALE_MAX_MBPS)
  return Math.min(1, fraction)
}

/** Angle in degrees from straight up (clockwise positive) for a position along the dial. */
export function dialAngle(fraction: number): number {
  return (fraction - 0.5) * GAUGE_SWEEP_DEGREES
}

/** Where a position along the dial sits on a circle of `radius` around `center` (SVG coordinates, y down). */
export function dialPoint(center: Point, radius: number, fraction: number): Point {
  const radians = (dialAngle(fraction) * Math.PI) / 180
  return { x: center.x + radius * Math.sin(radians), y: center.y - radius * Math.cos(radians) }
}

export function tickLabel(mbps: number): string {
  return mbps >= 1000 ? `${mbps / 1000}k` : String(mbps)
}
