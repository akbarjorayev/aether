import { BookOpenIcon as BookOpen } from "@phosphor-icons/react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GUIDE_TOPICS, type GuideState, type GuideTopicId } from "@/features/guide/guide-content"
import { useRetained } from "@/lib/use-retained"

interface GuideDialogProps {
  topic: GuideTopicId | null
  onTopicChange: (topic: GuideTopicId) => void
  onClose: () => void
  state: GuideState
}

/** "Explain everything": one tab per topic, each term with the reader's own value next to it. */
export function GuideDialog({ topic, onTopicChange, onClose, state }: GuideDialogProps) {
  // While the dialog fades out, keep the tab the reader was on instead of snapping back to "Start here".
  const shownTopic = useRetained(topic) ?? "basics"
  return (
    <Dialog open={topic !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5"><BookOpen weight="duotone" className="size-5 text-navy" aria-hidden />Guide</DialogTitle>
        </DialogHeader>
        <Tabs className="min-w-0" value={shownTopic} onValueChange={(value) => onTopicChange(value as GuideTopicId)}>
          {/* Ten topics: they wrap onto a second row instead of hiding behind a sideways scrollbar. */}
          <TabsList className="h-auto w-full flex-wrap justify-start gap-y-1 rounded-2xl group-data-horizontal/tabs:h-auto">
            {GUIDE_TOPICS.map(({ id, icon: Icon, title }) => (
              <TabsTrigger key={id} value={id} className="h-7 flex-none"><Icon />{title}</TabsTrigger>
            ))}
          </TabsList>
          {GUIDE_TOPICS.map(({ id, intro, terms }) => (
            <TabsContent key={id} value={id}>
              <ScrollArea className="h-[55vh] pr-3">
                <Alert className="mb-4"><AlertDescription>{intro}</AlertDescription></Alert>
                <div className="grid gap-3">
                  {terms.map(({ icon: Icon, term, text, ...rest }) => {
                    const value = "value" in rest ? rest.value(state) : null
                    return (
                      <div key={term} className="flex gap-3 rounded-lg border p-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                          <Icon className="size-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium">{term}</p>
                            {value ? <Badge variant="secondary" className="max-w-full truncate">Yours: {value}</Badge> : null}
                          </div>
                          <p className="text-sm text-muted-foreground">{text}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </ScrollArea>
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
