import { cn } from "@/lib/utils"

interface ArcsMarkProps {
  /** "loading" fills the arcs in turn (still when the user prefers reduced motion). */
  loading?: boolean
  className?: string
  title?: string
}

/** Aether's mark: a radio wave leaving a point. Used as the logo, the active page marker and the loader. */
export function ArcsMark({ loading = false, className, title }: ArcsMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className={cn("size-6", loading && "aether-arcs-loading", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <circle cx="5" cy="19" r="2" fill="currentColor" stroke="none" />
      <path className="aether-arc" d="M5 12.5a6.5 6.5 0 0 1 6.5 6.5" />
      <path className="aether-arc" d="M5 7.5a11.5 11.5 0 0 1 11.5 11.5" />
      <path className="aether-arc" d="M5 2.5A16.5 16.5 0 0 1 21.5 19" />
    </svg>
  )
}
