import { InfoIcon as Info } from "@phosphor-icons/react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { GuideTopicId } from "@/features/guide/guide-content"
import { useOpenGuide } from "@/features/guide/guide-context"

/** The ⓘ in every card header: opens the guide on that card's topic. */
export function InfoButton({ topic }: { topic: GuideTopicId }) {
  const openGuide = useOpenGuide()
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" size="icon-sm" onClick={() => openGuide(topic)} aria-label="Explain this" />}>
        <Info />
      </TooltipTrigger>
      <TooltipContent>Explain this</TooltipContent>
    </Tooltip>
  )
}
