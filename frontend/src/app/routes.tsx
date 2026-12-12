import type { RouteObject } from "react-router"

import { AppShell } from "@/app/app-shell"
import { PageError } from "@/app/page-error"
import { NotFoundPage } from "@/pages/not-found-page"

// Each page is its own chunk, fetched the first time someone opens it.
export const appRoutes: RouteObject[] = [
  {
    Component: AppShell,
    ErrorBoundary: PageError,
    children: [
      {
        ErrorBoundary: PageError,
        children: [
          { index: true, lazy: async () => ({ Component: (await import("@/pages/overview-page")).OverviewPage }) },
          { path: "devices", lazy: async () => ({ Component: (await import("@/pages/devices-page")).DevicesPage }) },
          { path: "router", lazy: async () => ({ Component: (await import("@/pages/router-page")).RouterPage }) },
          { path: "wifi", lazy: async () => ({ Component: (await import("@/pages/wifi-page")).WifiPage }) },
          { path: "*", Component: NotFoundPage },
        ],
      },
    ],
  },
]
