import { createContext, useContext } from "react"

import type { GuideTopicId } from "@/features/guide/guide-content"

export const GuideContext = createContext<(topic?: GuideTopicId) => void>(() => undefined)

export const useOpenGuide = () => useContext(GuideContext)
