import { WORLD_RADIUS, groundAt, shoreAt } from '../terrain'

/**
 * Jólakötturinn, the Yule Cat: as big as a house, and it eats whoever got no new clothes for Christmas. Here it is
 * only ever seen far off: two green eyes open on the rim of the valley, the whole cat stands black against the sky
 * for a few seconds, and it is gone. These are the when and the where; `yuleCat.tsx` draws it.
 */
export type Perch = { x: number; y: number; z: number }

/** How far out it stands: behind the crest of the crags that close the valley in (nobody walks further than twenty metres short of the rim) */
const OUT = WORLD_RADIUS + 9
/** Its paws are this far below the highest ground between it and the valley: it looks over the ridge, against the sky */
const SUNK = 1.5

/** The highest ground on the way in from a point on the rim */
function crest(sin: number, cos: number): number {
  let top = -Infinity
  for (let r = OUT - 22; r <= OUT; r += 2) top = Math.max(top, groundAt(sin * r, cos * r))
  return top
}

/** The places it shows itself: round the rim of the valley, wherever that is land */
export const PERCHES: Perch[] = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  return { x: sin * OUT, y: crest(sin, cos) - SUNK, z: cos * OUT }
}).filter(({ x, z }) => z - shoreAt(x) > 30)

/** It is never nearer than this: if the walker comes closer while it shows, it melts away at once */
export const KEEP_AWAY = 62

/**
 * The perch to show on: the one most nearly straight ahead of the walker (they should see it) among those far
 * enough off. `fx`, `fz` is the way the walker faces, on the ground.
 */
export function perchFor(walker: { x: number; z: number; fx: number; fz: number }, perches: readonly Perch[] = PERCHES): Perch {
  const { fx, fz } = walker
  let [best, score] = [perches[0], -Infinity]
  for (const perch of perches) {
    const [dx, dz] = [perch.x - walker.x, perch.z - walker.z]
    const far = Math.hypot(dx, dz)
    if (far < KEEP_AWAY + 12) continue
    const ahead = (dx * fx + dz * fz) / far
    if (ahead > score) [best, score] = [perch, ahead]
  }
  return best
}

/** Seconds: the first showing after stepping out, the wait between showings, and how long one lasts */
export const SHOWING = { first: 26, every: 95, eyes: 1.6, rises: 2.4, stands: 6.5, melts: 2.2 } as const
const WHOLE = SHOWING.eyes + SHOWING.rises + SHOWING.stands + SHOWING.melts

const ramp = (lo: number, hi: number, v: number) => Math.min(1, Math.max(0, (v - lo) / (hi - lo)))

/**
 * What shows `t` seconds after stepping out: which showing it is, how open the eyes are and how much of the cat is
 * there, each 0 to 1. The eyes open first, in the dark; the cat stands up round them; it melts and the eyes go last.
 */
export function showing(t: number): { round: number; eyes: number; body: number } {
  const since = t - SHOWING.first
  if (since < 0) return { round: -1, eyes: 0, body: 0 }
  const round = Math.floor(since / SHOWING.every)
  const at = since - round * SHOWING.every
  if (at > WHOLE) return { round, eyes: 0, body: 0 }
  const leaving = WHOLE - at
  return {
    round,
    eyes: Math.min(ramp(0, 0.5, at), ramp(0, 0.6, leaving)),
    body: Math.min(ramp(SHOWING.eyes, SHOWING.eyes + SHOWING.rises, at), ramp(0.5, SHOWING.melts + 0.5, leaving)),
  }
}
