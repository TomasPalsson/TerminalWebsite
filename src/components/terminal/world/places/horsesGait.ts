import { JOINTS, type V3 } from './horsesSdf'
import { rotX } from './horsesPose'

/** How far into its own cycle each leg is when the cycle starts. Legs are 0 FL, 1 FR, 2 HL, 3 HR; they land in the order left hind, left fore, right hind, right fore, a quarter cycle apart. */
export const LEG_PHASE = [0.75, 0.25, 0, 0.5]

export type Gait = {
  /** Metres between two prints of the same hoof */
  stride: number
  /** Share of the cycle a hoof is on the ground */
  duty: number
  /** Highest bend of the knee or hock in the swing */
  flex: number
}

/** Walk at 1 m/s, tolt from about 3 m/s: the same order, shorter stance, higher action */
export function gaitFor(speed: number): Gait {
  const v = Math.max(0, speed)
  return { stride: 0.78 + 0.23 * v, duty: Math.min(0.7, Math.max(0.5, 0.72 - 0.065 * v)), flex: Math.min(1.35, 0.8 + 0.18 * v) }
}

/** Length of leg from hip to hoof, front and hind */
const REACH = [1.0, 1.06]

const smooth = (k: number) => k * k * (3 - 2 * k)

/** Angles of hip, knee (hock) and fetlock for one leg, about x; a positive angle swings the foot back */
export function legAngles(leg: number, phase: number, speed: number): [number, number, number] {
  const hind = leg >= 2
  const { stride, duty, flex } = gaitFor(speed)
  const u = (((phase + LEG_PHASE[leg]) % 1) + 1) % 1
  const sweep = (stride * duty) / 2
  const from = (s: number) => -Math.asin(Math.max(-0.95, Math.min(0.95, s / REACH[hind ? 1 : 0])))
  if (u < duty) {
    const k = u / duty
    return [from(sweep * (1 - 2 * k)), (hind ? -1 : 1) * 0.06, -0.14 * Math.sin(Math.PI * k)]
  }
  const w = (u - duty) / (1 - duty)
  const bend = Math.sin(Math.PI * Math.pow(w, 0.8))
  return [from(-sweep + 2 * sweep * smooth(w)), (hind ? -1 : 1) * flex * bend, (hind ? -1 : 1) * 0.55 * bend]
}

/** Where a hoof is in horse space, by the same chain the vertex shader turns */
export function hoofAt(leg: number, [a0, a1, a2]: [number, number, number]): V3 {
  const [hip, knee, fetlock] = JOINTS[leg >= 2 ? 1 : 0]
  const sign = leg % 2 === 0 ? 1 : -1
  const at = (j: V3): V3 => [sign * j[0], j[1], j[2]]
  const [H, K, F] = [at(hip), at(knee), at(fetlock)]
  const turn = (p: V3, c: V3, a: number): V3 => {
    const r = rotX([p[0] - c[0], p[1] - c[1], p[2] - c[2]], a)
    return [c[0] + r[0], c[1] + r[1], c[2] + r[2]]
  }
  const hoof: V3 = [H[0], 0.012, leg >= 2 ? -0.5 : 0.5]
  return turn(turn(turn(hoof, F, a2), K, a1), H, a0)
}
