import { seededRandom } from '../../random'
import { smoothstep } from '../terrain'

/**
 * When the geyser goes off, and what its water is doing in between. Like Strokkur it does not keep time: a minute
 * to a minute and a half of quiet, the pool heaving more and more, then the surface domes into one turquoise
 * bubble that bursts into a column. One time in three a second, smaller burst follows the first. The fallen water
 * runs back down the pipe, the bowl stands empty for a moment, and fills again.
 */

/** One eruption: when its column leaves the pool, and how strong it is (1 is the tallest there is) */
export type Burst = { at: number; power: number }

/** Seconds: quiet between eruptions, and how soon a second burst follows a first */
export const QUIET = { least: 60, most: 100 } as const
export const TWICE = { chance: 0.32, least: 4.4, most: 5.4 } as const
/** Seconds the dome takes to swell before it bursts, and for how long the pipe goes on throwing water */
export const DOME = 1.7
export const JET = 1.3
/** The tallest column, metres; the weakest first burst is two thirds of that */
export const TALLEST = 15
export const G = 9.8
/** Seconds after a burst at which the bowl starts to empty, is empty, starts to fill and is full again */
export const DRAIN = { from: 5.6, empty: 9.5, fill: 13, full: 34 } as const
/** How much higher than the column its steam climbs (metres), and the shortest and longest a puff of it is seen (seconds): it is what shows over the farm's roofs */
export const PLUME = { climb: 9, least: 14, most: 28 } as const
/** How far the pool rises and sinks as it breathes, at its most restless, metres */
export const BREATH = 0.13
/** Seconds before a burst from which the pool spits: small splashes, more and higher as the burst nears */
export const SPITS = 13
/** How long the sinter stays wet after a burst: seconds till it starts to dry, and till it is dry */
export const DRY = { from: 22, to: 58 } as const
/** How far the water sinks into the bowl when it has all run back, metres */
export const SINK = 1.25

/** The speed water leaves the pipe at to climb as high as a burst of this power does */
export const speedOf = (power: number) => Math.sqrt(2 * G * TALLEST * power)

/** How high the top of the column stands `since` seconds after it left the pool: thrown, held up by what follows, and fallen */
export function columnAt(since: number, power: number): number {
  if (since <= 0 || power <= 0) return 0
  let top = 0
  for (let sent = 0; sent <= Math.min(since, JET); sent += 0.05) {
    // The pipe runs out of breath: what leaves last leaves slower
    const v = speedOf(power) * (1 - 0.45 * (sent / JET) ** 2)
    const t = since - sent
    top = Math.max(top, v * t - 0.5 * G * t * t)
  }
  return top
}

/** How far the dome has swelled, 0 flat to 1 about to burst, `until` seconds before it does */
export function domeAt(until: number): number {
  if (until >= DOME || until < 0) return 0
  const k = 1 - until / DOME
  return k * k * (3 - 2 * k)
}

/**
 * Where the pool's surface stands against a full bowl, metres (negative is sunk): run back down the pipe after a
 * burst, filling again, heaving a hand's breadth up and down and breathing, harder as the next eruption nears.
 */
export function surfaceAt(t: number, since: number, until: number): number {
  const sunk = SINK * (smoothstep(DRAIN.from, DRAIN.empty, since) - smoothstep(DRAIN.fill, DRAIN.full, since))
  const restless = 0.35 + 0.65 * smoothstep(14, 0, until)
  const heave = 0.035 * restless * (Math.sin(t * 1.9) * Math.sin(t * 0.43 + 1) + 0.5 * Math.sin(t * 3.1 + 2))
  // And it breathes: every eight seconds or so it wells up over the lip, and is sucked back down
  const breath = BREATH * restless * Math.sin(t * 0.8) * Math.abs(Math.sin(t * 0.8))
  return (heave + breath) * (1 - sunk / SINK) - sunk
}

/** How wet the fallen water has left the sinter `since` seconds after a burst, 0..1 */
export const wetAt = (since: number) => (since < 0 ? 0 : smoothstep(0.6, 2.8, since) * (1 - smoothstep(DRY.from, DRY.to, since)))

/** What happened since the clock was last asked: the dome began to swell, or the column left the pool */
export type Happening = { kind: 'swell' | 'burst'; burst: Burst }

const NEVER: Burst = { at: -1e4, power: 0 }

/** Bursts brought forward for somebody waiting by the pool, kept for every clock of the same seed: key seed·1000 + which burst, value when */
const hurried = new Map<number, number>()
/** The least quiet before a burst brought forward, seconds: the bowl has to have filled again */
export const HURRY_QUIET = 30

/**
 * Brings the next burst of every geyser clock of `cycle`'s seed forward to `by` (world time), or as soon after the
 * last as the bowl allows; clocks made later catch up on it too, so the drawn geyser and the hunt's stay in step.
 */
export function hurryGeyser(cycle: Cycle, by: number) {
  const at = Math.max(by, cycle.last.at + HURRY_QUIET)
  if (at < cycle.next.at) hurried.set(cycle.seed * 1000 + cycle.count, at)
}

/** The geyser's own clock (the world's time starts at 40, so the first burst is half a minute in). `step(t)` brings it to the world's time; `last`, `before` and `next` are what the shaders draw from. */
export class Cycle {
  /** The latest burst and the one before it: a burst's steam is still in the air when a second one follows */
  last: Burst = NEVER
  before: Burst = NEVER
  next: Burst
  /** How many bursts there have been */
  count = 0
  private random: () => number
  private warned = false
  readonly seed: number

  constructor(seed = 11, first = 66) {
    this.seed = seed
    this.random = seededRandom(seed)
    this.next = { at: first, power: 0.8 + this.random() * 0.2 }
  }

  /** The burst that comes after this one: a smaller second one soon, or a full one after a long quiet */
  private after(burst: Burst, second: boolean): Burst {
    const r = this.random
    if (!second && r() < TWICE.chance) return { at: burst.at + TWICE.least + r() * (TWICE.most - TWICE.least), power: 0.45 + r() * 0.2 }
    return { at: burst.at + QUIET.least + r() * (QUIET.most - QUIET.least), power: 0.68 + r() * 0.32 }
  }

  /** Brings the clock to `t`. Answers what began since it was last asked, if anything did. */
  step(t: number): Happening | null {
    let seen: Happening | null = null
    this.hurry()
    while (t >= this.next.at) {
      const second = this.next.at - this.last.at < TWICE.most + 1
      this.before = this.last
      this.last = this.next
      this.next = this.after(this.last, second)
      this.warned = false
      this.count++
      seen = { kind: 'burst', burst: this.last }
      this.hurry()
    }
    if (!seen && !this.warned && this.next.at - t < DOME) {
      this.warned = true
      seen = { kind: 'swell', burst: this.next }
    }
    return seen
  }

  /** The next burst comes sooner if it was brought forward (see `hurryGeyser`) */
  private hurry() {
    const at = hurried.get(this.seed * 1000 + this.count)
    if (at !== undefined && at < this.next.at) this.next.at = at
  }

  /** Whether the next burst follows hard on the last: then no dome swells, the bowl is still in uproar */
  get second(): boolean {
    return this.next.at - this.last.at < TWICE.most + 1
  }
}
