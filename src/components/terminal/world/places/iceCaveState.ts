import { worldUniforms } from '../worldUniforms'
import { CRYSTAL_ARRAYS } from './iceCaveGlsl'
import { CRYSTALS } from './iceCaveLayout'
import { ringChord, ringNote } from './iceCaveSound'

/** What has been played on the crystals: which one rang last, and how far along the rising order the player is */

/** The next place along the rising run after crystal `i` rings; `done` once all seven rang in order */
export function advance(progress: number, i: number): { progress: number; done: boolean } {
  if (i === progress) return progress + 1 === CRYSTALS.length ? { progress: 0, done: true } : { progress: progress + 1, done: false }
  return { progress: i === 0 ? 1 : 0, done: false }
}

let progress = 0

/** Somebody touched crystal `i`: it rings and flares, and the ripple leaves it; in order, the whole cave blazes */
export function strike(i: number) {
  const now = worldUniforms.uTime.value
  CRYSTAL_ARRAYS.uHit.value[i] = now
  ringNote(i)
  const next = advance(progress, i)
  progress = next.progress
  if (!next.done) return
  CRYSTAL_ARRAYS.uBlazeAt.value = now
  CRYSTALS.forEach((_, k) => {
    CRYSTAL_ARRAYS.uHit.value[k] = now
  })
  ringChord()
}
