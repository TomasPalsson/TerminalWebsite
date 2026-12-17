/** Seconds the lamp takes to turn once; with two beams one sweeps past every half of it */
export const PERIOD = 18
/** The beams point a little below level, so they come down on the land and the cabin windows at 80 m */
export const TILT = -0.15
/** Half the angle of the wide cone, radians */
export const WIDE = 0.1
export const BEAM_LENGTH = 90

const HALF = Math.PI / 2

/** Where the beams point, as a turn about the vertical axis; time in seconds */
export const angleAt = (seconds: number) => (seconds / PERIOD) * Math.PI * 2 + 0.6

/** Difference of two bearings folded to -90..90 degrees: two beams point opposite ways */
function folded(bearing: number, angle: number): number {
  let d = (bearing - angle) % Math.PI
  if (d > HALF) d -= Math.PI
  if (d < -HALF) d += Math.PI
  return d
}

/** Bearing of a point seen from the lamp, as the beam angle measures it */
const bearingOf = (dx: number, dz: number) => Math.atan2(-dz, dx)

/** 1 when a beam passes right through the offset from the lamp, falling to 0 beside it */
export function throughPoint(angle: number, dx: number, dy: number, dz: number): number {
  const d = folded(bearingOf(dx, dz), angle)
  const e = Math.atan2(dy, Math.hypot(dx, dz)) - TILT
  return Math.exp(-(d * d + e * e) / (WIDE * 1.2) ** 2)
}

/** How much of a lens face is turned toward a viewer: the glint of a far lighthouse, 0.. 1 */
export function lensFacing(angle: number, dx: number, dz: number): number {
  const d = folded(bearingOf(dx, dz), angle)
  return Math.exp(-(d * d) / 0.3 ** 2)
}

/** The lamp swells as each beam comes round, twice a turn */
export const pulseAt = (angle: number) => 0.5 + 0.5 * Math.cos(2 * angle)

/** What the switch decides and what the frame loop settles; read by the lamp's light */
export const lightState = { on: true, power: 1, level: 1, flash: 0, glint: 0 }

/** Eases the power toward its target and returns it, so the beam fades rather than snaps */
export function settle(seconds: number): number {
  const target = lightState.on ? 1 : 0
  lightState.power += (target - lightState.power) * Math.min(1, seconds * 3)
  if (Math.abs(target - lightState.power) < 0.002) lightState.power = target
  return lightState.power
}
