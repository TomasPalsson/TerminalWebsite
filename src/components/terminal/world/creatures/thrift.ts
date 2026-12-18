import type { Quality } from '../../quality'

/** A device that has to be spared: a phone, or anything that could not keep up */
export const spared = (quality: Quality): boolean => quality === 'low' || quality === 'minimal'

/**
 * Metres off, and the seconds between two poses of an animal nearer than that. A horse sixty metres away is a
 * finger's width on the screen: its legs read as walking at twenty poses a second as well as at sixty.
 */
const BANDS: [number, number][] = [[30, 0], [60, 1 / 30], [100, 1 / 20], [Infinity, 1 / 12]]
/** On a device to be spared the same, at half the rate, and the first step down comes from here already */
export const SPARED_FROM = 15
const SPARING = 1 / 30

/**
 * Seconds to let pass between two poses of an animal: none close by, more the further off, and twice as many on a
 * device to be spared. Posing is bone work on the processor (every clip of every animal blended, every bone
 * placed), which is what a phone has least of.
 */
export function poseEvery(quality: Quality, distance: number): number {
  const every = BANDS.find(([within]) => distance < within)?.[1] ?? 0
  if (!spared(quality)) return every
  return every > 0 ? every * 2 : distance < SPARED_FROM ? 0 : SPARING
}

/** How many of a flock or herd of `count` a device shows: all of them, two in three on a phone, half on the weakest; never none */
export function thinned(count: number, quality: Quality): number {
  const share = quality === 'minimal' ? 1 / 2 : quality === 'low' ? 2 / 3 : 1
  return Math.max(1, Math.ceil(count * share))
}

/** Switched off by scripts/recheck/strip.mjs when the picture is not taken from where the walker stands */
export const thrift = { on: true }

/** Saves up the time of frames that are let pass, so that nothing runs slow for being posed less often */
export class Pacer {
  private waited = 0

  /** Takes this frame's seconds; answers the seconds to act on now, or 0 when this frame is one to let pass */
  take(delta: number, every: number): number {
    this.waited += delta
    // A frame is never quite a sixtieth: one that falls a hair short of the wait still counts
    if (this.waited < every - 0.004) return 0
    const due = this.waited
    this.waited = 0
    return due
  }
}
