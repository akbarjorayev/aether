import { MonitorIcon, MoonIcon, SunIcon } from "@phosphor-icons/react"
import { useTheme } from "next-themes"
import { useSyncExternalStore } from "react"

import { SegmentedControl, type SegmentOption } from "@/components/segmented-control"

type ThemeChoice = "system" | "light" | "dark"

const THEMES: readonly SegmentOption<ThemeChoice>[] = [
  { value: "system", label: "Match system", icon: MonitorIcon },
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
]

const subscribeNever = () => () => undefined

/** System / Light / Dark. "System" follows Windows' own setting, and is always one click away. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  // The stored choice is only known in the browser; show nothing picked until then rather than the wrong one.
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false)
  const current = mounted ? ((theme ?? "system") as ThemeChoice) : null

  return <SegmentedControl label="Theme" value={current} options={THEMES} onChange={setTheme} className={className} />
}
