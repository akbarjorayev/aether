import type { Icon } from "@phosphor-icons/react"

import { CopyButton } from "@/components/copy-button"

interface ExplainedFieldProps {
  icon: Icon
  label: string
  value: string
  explain: string
  copy?: boolean
}

/** A value plus a one-line, plain-language explanation of what it means. Used in the detail sheets. */
export function ExplainedField({ icon: Glyph, label, value, explain, copy = false }: ExplainedFieldProps) {
  return (
    <div className="flex gap-3 rounded-lg border p-3">
      <Glyph className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm font-medium break-all">{value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{explain}</p>
      </div>
      {copy && <CopyButton value={value} />}
    </div>
  )
}
