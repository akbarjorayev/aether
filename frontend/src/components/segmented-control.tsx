import type { Icon } from "@phosphor-icons/react"
import { useId } from "react"

import { cn } from "@/lib/utils"

export interface SegmentOption<T extends string> {
  value: T
  label: string
  /** Given an icon, the segment shows only the icon; the label becomes its accessible name and tooltip. */
  icon?: Icon
}

interface SegmentedControlProps<T extends string> {
  label: string
  value: T | null
  options: readonly SegmentOption<T>[]
  onChange: (value: T) => void
  className?: string
}

/**
 * Aether's one-of-a-few picker: a pill track with a thumb that slides to the chosen segment.
 * Built on native radio inputs, so arrow keys, focus and screen readers work without extra code.
 * Segments are equal width, which lets the thumb move by whole multiples of its own width.
 */
export function SegmentedControl<T extends string>({ label, value, options, onChange, className }: SegmentedControlProps<T>) {
  const name = useId()
  const index = options.findIndex((option) => option.value === value)

  return (
    <fieldset
      className={cn("relative grid w-fit auto-cols-fr grid-flow-col rounded-full bg-muted p-0.5", className)}
    >
      <legend className="sr-only">{label}</legend>
      <span
        data-testid="segmented-thumb"
        aria-hidden
        className={cn(
          "absolute inset-y-0.5 left-0.5 rounded-full bg-card shadow-sm ring-1 ring-border dark:bg-input transition-transform duration-300 ease-[cubic-bezier(0.3,1.3,0.5,1)] motion-reduce:transition-none",
          index < 0 && "opacity-0",
        )}
        style={{ width: `calc((100% - 0.25rem) / ${options.length})`, transform: `translateX(${Math.max(index, 0) * 100}%)` }}
      />
      {options.map((option) => {
        const checked = option.value === value
        const Glyph = option.icon
        return (
          <label
            key={option.value}
            title={Glyph ? option.label : undefined}
            className={cn(
              "relative z-10 flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
              Glyph && "px-2.5",
              checked && "text-navy hover:text-navy",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              aria-label={option.label}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {Glyph ? <Glyph weight={checked ? "fill" : "regular"} className="size-4" aria-hidden /> : option.label}
          </label>
        )
      })}
    </fieldset>
  )
}
