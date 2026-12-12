import { NavLink } from "react-router"

import { PAGES } from "@/app/pages"
import { ArcsMark } from "@/components/brand/arcs-mark"
import { cn } from "@/lib/utils"

/** Desktop: a row of links in the top bar. The active page wears the Aether arcs instead of its icon. */
export function TopNav() {
  return (
    <nav aria-label="Pages" className="hidden items-center gap-1 md:flex">
      {PAGES.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          end
          className={({ isActive }) => cn(
            "flex h-8 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
            isActive && "bg-accent text-accent-foreground",
          )}
        >
          {({ isActive }) => (
            <>
              {isActive ? <ArcsMark className="size-4" /> : <Icon className="size-4" aria-hidden />}
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** Mobile: a tab bar along the bottom edge, within thumb reach. */
export function BottomNav() {
  return (
    <nav aria-label="Pages" className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <div className="grid grid-cols-4">
        {PAGES.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end
            className={({ isActive }) => cn(
              "flex flex-col items-center gap-1 py-2 text-xs font-medium text-muted-foreground",
              isActive && "text-primary",
            )}
          >
            {({ isActive }) => (
              <>
                {isActive ? <ArcsMark className="size-5" /> : <Icon className="size-5" aria-hidden />}
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
