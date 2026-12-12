import type { Icon } from "@phosphor-icons/react"

import { CopyButton } from "@/components/copy-button"

interface StatProps {
  icon: Icon
  label: string
  value: React.ReactNode
  unit?: string
  copy?: string | null
}

export function Stat({ icon: Glyph, label, value, unit, copy }: StatProps) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border p-3">
      <Glyph className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium tabular-nums">
          {value ?? "—"}
          {unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{unit}</span>}
        </p>
      </div>
      {copy && <CopyButton value={copy} />}
    </div>
  )
}
