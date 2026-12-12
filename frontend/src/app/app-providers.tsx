import { ThemeProvider } from "next-themes"
import type { ReactNode } from "react"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ActivityLogProvider } from "@/features/activity-log/activity-log-provider"
import { GuideProvider } from "@/features/guide/guide-provider"
import { NetworkScanProvider } from "@/features/network-scan/network-scan-provider"
import { SpeedTestProvider } from "@/features/speed-test/speed-test-provider"

/** App-lifetime state. Everything here outlives page changes; the order follows who depends on whom. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <ActivityLogProvider>
          <NetworkScanProvider>
            <SpeedTestProvider>
              <GuideProvider>
                {children}
                <Toaster />
              </GuideProvider>
            </SpeedTestProvider>
          </NetworkScanProvider>
        </ActivityLogProvider>
      </TooltipProvider>
    </ThemeProvider>
  )
}
