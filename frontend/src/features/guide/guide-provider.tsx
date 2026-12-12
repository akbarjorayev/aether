import { lazy, Suspense, useCallback, useState, type ReactNode } from "react"

import type { GuideTopicId } from "@/features/guide/guide-content"
import { GuideContext } from "@/features/guide/guide-context"
import { useNetworkScan } from "@/features/network-scan/network-scan-context"
import { useSpeedTestState } from "@/features/speed-test/speed-test-context"

// The guide's text and tabs download the first time someone opens it, not with the app.
const GuideDialog = lazy(() => import("@/features/guide/guide-dialog").then((module) => ({ default: module.GuideDialog })))

/** The plain-language guide. Any ⓘ on any page opens it on that card's topic, next to the reader's own values. */
export function GuideProvider({ children }: { children: ReactNode }) {
  const [topic, setTopic] = useState<GuideTopicId | null>(null)
  const [everOpened, setEverOpened] = useState(false)
  const { link, publicInfo, scan, profiles, bestChannel } = useNetworkScan()
  const speed = useSpeedTestState()
  const openGuide = useCallback((next: GuideTopicId = "basics") => {
    setEverOpened(true)
    setTopic(next)
  }, [])

  return (
    <GuideContext.Provider value={openGuide}>
      {children}
      {everOpened && (
        <Suspense fallback={null}>
          <GuideDialog
            topic={topic}
            onTopicChange={setTopic}
            onClose={() => setTopic(null)}
            state={{
              wifi: link.wifi,
              iface: link.iface,
              speed: speed.state,
              publicInfo: publicInfo.data,
              devices: scan.data?.devices ?? null,
              profiles: profiles.data,
              bestChannel,
            }}
          />
        </Suspense>
      )}
    </GuideContext.Provider>
  )
}
