import { useCallback, useMemo, useRef, useState, type ReactNode } from "react"

import { ActivityLogContext, MAX_LOG_ENTRIES, type LogEntry, type LogLevel } from "@/features/activity-log/activity-log-context"

const clockTime = () => new Date().toLocaleTimeString([], { hour12: false })

export function ActivityLogProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<LogEntry[]>([])
  const nextId = useRef(0)

  const write = useCallback((level: LogLevel, message: string) => {
    nextId.current += 1
    const entry = { id: nextId.current, time: clockTime(), level, message }
    setEntries((current) => [...current, entry].slice(-MAX_LOG_ENTRIES))
  }, [])

  const value = useMemo(() => ({ entries, write }), [entries, write])
  return <ActivityLogContext.Provider value={value}>{children}</ActivityLogContext.Provider>
}
