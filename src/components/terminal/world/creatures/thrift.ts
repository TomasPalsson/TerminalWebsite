import type { Quality } from '../../quality'

/** From this many metres off, an animal posed twenty times a second cannot be told from one posed every frame */
export const SPARED_FROM = 30
/** Seconds between two poses of an animal that far off, on a device that has to be spared */
const SPARING = 1 / 20

/**
 * Seconds to let pass between two poses of a herd: none on a strong machine or close by. Posing is bone work on the
 * processor (every clip of every animal blended, every bone placed), which is what a phone has least of.
 */
export const poseEvery = (quality: Quality, distance: number): number => ((quality === 'low' || quality === 'minimal') && distance > SPARED_FROM ? SPARING : 0)

/** Saves up the time of frames that are let pass, so that nothing runs slow for being posed less often */
export class Pacer {
  private waited = 0

  /** Takes this frame's seconds; answers the seconds to act on now, or 0 when this frame is one to let pass */
  take(delta: number, every: number): number {
    this.waited += delta
    if (this.waited < every) return 0
    const due = this.waited
    this.waited = 0
    return due
  }
}
