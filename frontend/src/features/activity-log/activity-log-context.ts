import { createContext, useContext } from "react"

export type LogLevel = "info" | "ok" | "warn" | "error"

export interface LogEntry {
  id: number
  time: string
  level: LogLevel
  message: string
}

export interface ActivityLog {
  entries: LogEntry[]
  write: (level: LogLevel, message: string) => void
}

export const MAX_LOG_ENTRIES = 100

export const ActivityLogContext = createContext<ActivityLog | null>(null)

/** What Aether did this session. Lives above the pages, so it survives navigation. */
export function useActivityLog(): ActivityLog {
  const log = useContext(ActivityLogContext)
  if (!log) throw new Error("useActivityLog must be used inside <ActivityLogProvider>")
  return log
}
