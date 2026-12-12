import type { NearbyNetwork } from "@/lib/types"

export const CHANNELS_24 = Array.from({ length: 13 }, (_, i) => i + 1)
const NON_OVERLAPPING_24 = [1, 6, 11]
const OVERLAP_SPAN = 5 // a 20 MHz signal bleeds into channels up to 4 away on 2.4 GHz

export interface ChannelCrowding {
  channel: number
  score: number
  networks: number
}

/**
 * How crowded each 2.4 GHz channel is: every other network adds interference that fades with channel distance
 * and with how weak it is here. Our own network is left out because we're choosing a channel for it.
 */
export function channelCrowding(networks: NearbyNetwork[], ownSsid: string | null | undefined) {
  const others = networks
    .filter((n) => n.ssid !== ownSsid)
    .flatMap((n) => n.access_points)
    .filter((ap) => ap.band?.startsWith("2.4") && ap.channel != null)

  const rows: ChannelCrowding[] = CHANNELS_24.map((channel) => ({
    channel,
    networks: others.filter((ap) => ap.channel === channel).length,
    score: others.reduce((sum, ap) => {
      const distance = Math.abs(channel - (ap.channel ?? 0))
      return distance < OVERLAP_SPAN ? sum + ((OVERLAP_SPAN - distance) / OVERLAP_SPAN) * ((ap.signal_percent ?? 0) / 100) : sum
    }, 0),
  }))
  const scoreOf = (channel: number) => rows[channel - 1].score
  const best = NON_OVERLAPPING_24.reduce((a, b) => (scoreOf(b) < scoreOf(a) ? b : a))
  return { rows, best }
}

export function fiveGhzChannels(networks: NearbyNetwork[]) {
  const tally = new Map<number, number>()
  for (const ap of networks.flatMap((n) => n.access_points)) {
    if (ap.band?.startsWith("5") && ap.channel != null) tally.set(ap.channel, (tally.get(ap.channel) ?? 0) + 1)
  }
  return [...tally.entries()].sort(([a], [b]) => a - b)
}
