import { groundAt } from '../terrain'
import { gaitFor, legAngles } from './horsesGait'
import type { HorseUniforms } from './horsesMaterials'
import { rotY } from './horsesPose'
import type { Breather } from './horsesSteam'
import type { Wanderer } from './horsesWander'

const smooth = (lo: number, hi: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return k * k * (3 - 2 * k)
}

/** The animation state a horse keeps between frames */
export type Body = { phase: number; scale: number; cock: number }

export const newBodies = (): Body[] => [
  { phase: 0, scale: 1, cock: 2 },
  { phase: 0.3, scale: 0.97, cock: 3 },
  { phase: 0.6, scale: 1.03, cock: 2 },
]

/** A burst of ear flicks now and then, one ear at a time */
const flick = (t: number, seed: number) => Math.pow(Math.max(0, Math.sin(t * 0.9 + seed) * Math.sin(t * 0.61 + seed * 1.7)), 5) * Math.sin(t * 34 + seed) * 0.45

/** Where the ground is under the four corners of the horse, as height and the lean it gives the body */
function lean(w: Wanderer): { y: number; pitch: number; roll: number } {
  const [s, c] = [Math.sin(w.heading), Math.cos(w.heading)]
  const at = (fx: number, fz: number) => groundAt(w.x + c * fx + s * fz, w.z - s * fx + c * fz)
  const [front, hind, left, right] = [at(0, 0.5), at(0, -0.5), at(0.17, 0), at(-0.17, 0)]
  return { y: (front + hind + left + right) / 4, pitch: Math.atan2(hind - front, 1), roll: Math.atan2(left - right, 0.34) }
}

/** Wind in the horse's own space: what is blowing, less what the horse itself makes by running */
function air(w: Wanderer, t: number, i: number): [number, number, number, number] {
  const gust = 0.5 + 0.5 * Math.sin(t * 0.4 + i) * Math.sin(t * 0.13 + 1)
  const [wx, wz] = [0.7 * Math.sin(t * 0.17) + 0.5, 0.35 * Math.cos(t * 0.11)]
  const [vx, vz] = [Math.sin(w.heading) * w.speed, Math.cos(w.heading) * w.speed]
  const [lx, , lz] = rotY([(wx - vx) * (0.4 + 0.6 * gust), 0, (wz - vz) * (0.4 + 0.6 * gust)], -w.heading)
  return [lx, 0.18 + 0.12 * gust + Math.min(1, w.speed / 3.4) * 0.5, lz, gust]
}

/** Writes one horse into the shaders' slots */
export function poseHorse(u: HorseUniforms, body: Body, w: Wanderer, i: number, t: number, dt: number, out: Breather) {
  const { y, pitch, roll } = lean(w)
  const gait = gaitFor(w.speed)
  body.phase = (body.phase + (w.speed * dt) / gait.stride) % 1
  const moving = smooth(0.1, 0.4, w.speed)
  const run = smooth(1.6, 3, w.speed)
  const bank = Math.atan((w.speed * w.turn) / 9.81)
  const sway = (1 - moving) * Math.sin(t * 0.31 + i * 2) * 0.02
  const bob = -Math.cos(body.phase * Math.PI * 4) * (0.008 + 0.012 * run) * moving
  const shiver = smooth(0.55, 0.9, Math.sin(t * 0.37 + i * 2.1) * Math.sin(t * 0.23 + i))
  u.uPlace.value[i].set(w.x, y, w.z, w.heading)
  u.uTilt.value[i].set(pitch + 0.02 * Math.sin(body.phase * Math.PI * 4) * moving, roll - bank + sway, bob, shiver)
  for (let leg = 0; leg < 4; leg++) {
    const [hip, knee, fetlock] = legAngles(leg, body.phase, w.speed)
    const rest = leg === body.cock ? 1 - moving : 0
    u.uLeg.value[i * 4 + leg].set(hip * moving + 0.07 * rest, knee * moving - 0.32 * rest, fetlock * moving - 0.3 * rest, 0)
  }
  const { bend, flex, yaw } = w.neck
  const nod = Math.sin(body.phase * Math.PI * 2 + 0.4) * 0.05 * moving * (1 - run)
  u.uNeck.value[i].set(bend + nod, flex, yaw, 0.7 + 0.5 * moving + 0.6 * run)
  Object.assign(out, { x: w.x, y, z: w.z, heading: w.heading, speed: w.speed })
  Object.assign(out.neck, { bend: bend + nod, flex, yaw })
  const prick = -0.12 + 0.5 * w.ears
  const turn = w.gaze * 0.35
  u.uEars.value[i].set(prick + Math.max(0, flick(t, i)), prick + Math.max(0, flick(t, i + 4)), turn + flick(t, i + 8) * 0.3, turn - flick(t, i + 3) * 0.3)
  u.uTail.value[i].set(0.22 * Math.sin(t * 1.3 + i) + 0.2 * run * Math.sin(t * 6), 0.05 + 0.2 * moving + 0.85 * run, body.scale, 0)
  u.uAir.value[i].set(...air(w, t, i))
}
