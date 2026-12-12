export interface Sighting {
  firstSeen: Date
  count: number
}

/** Remembers which devices each scan found, so a device that joins later can be flagged as new. */
export class SightingTracker {
  private readonly sightings = new Map<string, Sighting>()
  private readonly now: () => Date
  private scans = 0

  constructor(now: () => Date = () => new Date()) {
    this.now = now
  }

  get scanCount(): number {
    return this.scans
  }

  /** Records one scan and returns the MACs seen for the first time (none on the very first scan). */
  record(macs: string[]): Set<string> {
    this.scans += 1
    const fresh = new Set<string>()
    for (const mac of macs) {
      const known = this.sightings.get(mac)
      if (known) {
        known.count += 1
        continue
      }
      this.sightings.set(mac, { firstSeen: this.now(), count: 1 })
      if (this.scans > 1) fresh.add(mac)
    }
    return fresh
  }

  get(mac: string): Sighting | null {
    return this.sightings.get(mac) ?? null
  }
}
