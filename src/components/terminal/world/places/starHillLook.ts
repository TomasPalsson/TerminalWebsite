/** Which constellation is being looked at, and how bright each should be. Pure, so it can be tested. */

export type Dir = readonly [number, number, number]

/** Looking further than this from every centre (cosine of the angle) picks nothing: 70 degrees */
const REACH = 0.34
/** A new one must beat the one already chosen by this much before the choice moves, so it does not flicker */
const STICK = 0.05

/**
 * Index of the centre nearest to the look direction, or -1. Both are unit vectors.
 * `current` is the choice so far; it is kept unless another is clearly nearer.
 */
export function pickConstellation(look: Dir, centres: readonly Dir[], current = -1): number {
  let best = -1
  let bestDot = REACH
  for (let i = 0; i < centres.length; i++) {
    const c = centres[i]
    const dot = look[0] * c[0] + look[1] * c[1] + look[2] * c[2]
    if (dot > bestDot) {
      best = i
      bestDot = dot
    }
  }
  if (best === -1 || current < 0 || current >= centres.length || best === current) return best
  const c = centres[current]
  const held = look[0] * c[0] + look[1] * c[1] + look[2] * c[2]
  return held > bestDot - STICK ? current : best
}

/** Brightness each constellation is heading for: the looked-at one full, the rest dim, all quiet when hidden */
export function targetLevel(index: number, picked: number, showing: boolean): number {
  if (!showing) return 0
  return index === picked ? 1 : 0.3
}

/** Unit vector for compass bearing and height above the horizon, both in radians. North is -z, east +x. */
export function skyDir(azimuth: number, altitude: number): [number, number, number] {
  const flat = Math.cos(altitude)
  return [Math.sin(azimuth) * flat, Math.sin(altitude), -Math.cos(azimuth) * flat]
}
