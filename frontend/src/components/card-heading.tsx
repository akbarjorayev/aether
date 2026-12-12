import type { Icon } from "@phosphor-icons/react"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { CardTitle } from "@/components/ui/card"

interface CardHeadingProps {
  icon: Icon
  title: string
  /** How many items the card lists; left out while unknown. */
  count?: number | null
  /** Short status badges after the title. */
  children?: ReactNode
}

/** Every card opens the same way: navy duotone icon, title, optional count. No subtitle; the ⓘ guide explains. */
export function CardHeading({ icon: Glyph, title, count, children }: CardHeadingProps) {
  return (
    <CardTitle className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      <Glyph weight="duotone" className="size-5 shrink-0 text-navy" aria-hidden />
      {title}
      {count != null && <Badge variant="secondary">{count}</Badge>}
      {children}
    </CardTitle>
  )
}
