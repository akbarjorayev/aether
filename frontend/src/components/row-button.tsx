import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * The name in a clickable table row, as a real button so keyboards and screen readers can use the row too.
 * It needs no click handler of its own: its click bubbles up to the row.
 */
export function RowButton({ className, ...props }: Omit<ComponentProps<"button">, "type" | "onClick">) {
  return (
    <button
      type="button"
      className={cn("block cursor-pointer truncate rounded-sm text-left font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none", className)}
      {...props}
    />
  )
}
