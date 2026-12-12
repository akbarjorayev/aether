import type { ReactNode } from "react"

interface PageHeaderProps {
  title: string
  aside?: ReactNode
}

export function PageHeader({ title, aside }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {aside}
    </div>
  )
}
