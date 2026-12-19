import { useEffect, useState } from 'react'

/**
 * What the thumbs have done since the page opened, for the hint that says how they walk and look: it goes once both
 * have been used (or after a while of play anyway), and comes back only to somebody who still stands where they began.
 */
export type Thumbs = {
  /** Pixels the walking stick has been pushed, all told */
  walked: number
  /** Pixels the looking thumb has dragged, all told */
  looked: number
  /** Seconds of walking about so far */
  seconds: number
  /** Seconds since either thumb last did anything */
  idle: number
}

export const thumbs: Thumbs = { walked: 0, looked: 0, seconds: 0, idle: 0 }

/** One full push of the stick, and a deliberate look round */
export const WALKED = 56
export const LOOKED = 80
/** Seconds of play after which the hint goes even if nobody touched anything */
export const LEARN_AFTER = 20
/** Seconds standing still, without having walked and looked, that bring it back */
export const STILL_AGAIN = 45

/** A thumb moved the stick or the view by `pixels` */
export function thumbMoved(kind: 'walk' | 'look', pixels: number) {
  if (kind === 'walk') thumbs.walked += pixels
  else thumbs.looked += pixels
  thumbs.idle = 0
}

/** A second of walking about went by; `holding` while the stick is held still, which is walking too */
export function thumbSecond(holding: boolean, t: Thumbs = thumbs) {
  t.seconds += 1
  t.idle = holding ? 0 : t.idle + 1
}

/** Both thumbs have been used: the hint has done its work for good */
export const thumbsLearned = (t: Thumbs = thumbs) => t.walked >= WALKED && t.looked >= LOOKED

/** Whether the hint should be up now */
export function thumbHintShown(t: Thumbs = thumbs): boolean {
  if (thumbsLearned(t)) return false
  return t.seconds < LEARN_AFTER || t.idle >= STILL_AGAIN
}

/** Counts the seconds while walking on a phone and says whether the hint is up; `holding` reads the stick */
export function useThumbHint(on: boolean, holding: () => boolean): boolean {
  const [shown, setShown] = useState(() => thumbHintShown())
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => {
      thumbSecond(holding())
      setShown(thumbHintShown())
    }, 1000)
    return () => clearInterval(timer)
  }, [on, holding])
  return shown
}
