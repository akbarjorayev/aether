import { BookOpenIcon as BookOpen, ScanIcon as ScanSearch } from "@phosphor-icons/react"
import { Link, useNavigation } from "react-router"

import { TopNav } from "@/app/nav"
import { ArcsMark } from "@/components/brand/arcs-mark"
import { ThemeSwitch } from "@/components/brand/theme-switch"
import { Button } from "@/components/ui/button"
import { useOpenGuide } from "@/features/guide/guide-context"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"

export function AppHeader() {
  const openGuide = useOpenGuide()
  const { scanning, runScan } = useNetworkScan()
  const pageLoading = useNavigation().state === "loading"

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-6 px-4 md:px-8">
        <Link to="/" className="flex items-center gap-2 rounded-lg text-primary" aria-label="Aether, overview">
          {/* The mark comes alive while Aether is busy: a sweep, or a page still arriving. */}
          <ArcsMark loading={scanning || pageLoading} className="size-6" />
          <span className="text-lg font-semibold tracking-tight text-foreground">Aether</span>
        </Link>
        <TopNav />
        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => openGuide()}>
            <BookOpen />
            <span className="hidden sm:inline">Guide</span>
          </Button>
          <Button size="sm" onClick={runScan} disabled={scanning}>
            <ScanSearch />
            {scanning ? "Scanning" : "Scan"}
          </Button>
          <ThemeSwitch className="hidden sm:flex" />
        </div>
      </div>
    </header>
  )
}
