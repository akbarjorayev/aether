import { TerminalWindowIcon as SquareTerminal } from "@phosphor-icons/react"
import { useEffect, useRef } from "react"

import { CardHeading } from "@/components/card-heading"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { LogEntry, LogLevel } from "@/features/activity-log/activity-log-context"
import { cn } from "@/lib/utils"

const LEVEL_CLASS: Record<LogLevel, string> = {
  info: "text-muted-foreground",
  ok: "text-foreground",
  warn: "text-foreground font-medium",
  error: "text-destructive",
}

export function LogCard({ entries }: { entries: LogEntry[] }) {
  const lines = useRef<HTMLDivElement>(null)

  // Scroll only the log's own viewport. scrollIntoView would also scroll the whole page down to this card.
  useEffect(() => {
    const viewport = lines.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  }, [entries])

  return (
    <Card>
      <CardHeader>
        <CardHeading icon={SquareTerminal} title="Activity" />
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-80 rounded-lg border bg-muted/40 p-3">
          <div ref={lines} className="space-y-1 font-mono text-xs">
            {entries.map(({ id, time, level, message }) => (
              <p key={id} className={cn("break-words", LEVEL_CLASS[level])}>
                <span className="text-muted-foreground">[{time}]</span> {message}
              </p>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
