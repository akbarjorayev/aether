import { Label, PolarAngleAxis, PolarRadiusAxis, RadialBar, RadialBarChart } from "recharts"

import { ChartContainer, type ChartConfig } from "@/components/ui/chart"

const chartConfig = { value: { label: "Value", color: "var(--primary)" } } satisfies ChartConfig

interface RadialMeterProps {
  /** 0..1 share of the full circle to fill. */
  fraction: number
  value: string
  caption: string
}

/**
 * A ring gauge built from shadcn's radial chart. The angle axis is fixed to 0–100 so the muted track always
 * spans the full circle and only the filled arc grows; radii are relative so the ring never clips its box.
 */
export function RadialMeter({ fraction, value, caption }: RadialMeterProps) {
  const percent = Math.round(Math.max(0, Math.min(1, fraction)) * 100)
  return (
    <ChartContainer config={chartConfig} className="mx-auto aspect-square w-full max-w-[200px]">
      <RadialBarChart data={[{ value: percent }]} startAngle={90} endAngle={-270} innerRadius="82%" outerRadius="100%" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <RadialBar dataKey="value" background={{ fill: "var(--muted)" }} fill="var(--color-value)" cornerRadius={999} isAnimationActive={false} />
        <PolarRadiusAxis tick={false} tickLine={false} axisLine={false}>
          <Label
            content={({ viewBox }) => {
              if (!viewBox || !("cx" in viewBox)) return null
              const { cx = 0, cy = 0 } = viewBox
              return (
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                  <tspan x={cx} y={cy - 6} className="fill-foreground text-4xl font-bold tabular-nums">{value}</tspan>
                  <tspan x={cx} y={cy + 22} className="fill-muted-foreground text-sm">{caption}</tspan>
                </text>
              )
            }}
          />
        </PolarRadiusAxis>
      </RadialBarChart>
    </ChartContainer>
  )
}
