import { Outlet } from "react-router"

import { AppHeader } from "@/app/app-header"
import { BottomNav } from "@/app/nav"
import { ThemeSwitch } from "@/components/brand/theme-switch"

export function AppShell() {
  return (
    <div className="min-h-svh">
      <AppHeader />
      <main className="mx-auto max-w-[1200px] px-4 pt-8 pb-28 md:px-8 md:pb-16">
        <Outlet />
        <ThemeSwitch className="mt-10 w-fit sm:hidden" />
      </main>
      <BottomNav />
    </div>
  )
}
