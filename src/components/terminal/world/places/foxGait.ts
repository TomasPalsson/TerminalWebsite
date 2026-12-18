import { smoothstep } from '../terrain'

/** Order of legs everywhere: front left, front right, hind left, hind right */
export type Four = [number, number, number, number]

type Gait = { reach: number; duty: number; lift: number; offsets: Four; /** Metres covered by one cycle */ stride: number; bob: number; flex: number; sway: number }

/** Hip to paw of the fore legs and of the hind legs as the fox stands, metres (foxRig.ts) */
export const LEG = { fore: 0.188, hind: 0.203 }

/**
 * Metres one round of the legs must cover for a paw that is down to stay where it was put: while it is down the body
 * goes on by `stride * duty`, and a leg swung `reach` either way carries its paw `2 * leg * sin(reach)`.
 */
const strideOf = (reach: number, duty: number) => (2 * LEG.fore * Math.sin(reach)) / duty

// A fox's legs are short: to cover ground it swings them wide and, faster, has them down for less of each round
const WALK: Gait = { reach: 0.55, duty: 0.6, lift: 0.75, offsets: [0.25, 0.75, 0, 0.5], stride: strideOf(0.55, 0.6), bob: 0.004, flex: 0.02, sway: 0.05 }
const TROT: Gait = { reach: 0.72, duty: 0.42, lift: 0.9, offsets: [0, 0.5, 0.5, 0], stride: strideOf(0.72, 0.42), bob: 0.011, flex: 0.04, sway: 0.07 }
const GALLOP: Gait = { reach: 0.95, duty: 0.22, lift: 1.1, offsets: [0.58, 0.46, 0.04, 0], stride: strideOf(0.95, 0.22), bob: 0.03, flex: 0.3, sway: 0.03 }

const mix = (a: number, b: number, k: number) => a + (b - a) * k

const copy = (g: Gait): Gait => ({ ...g, offsets: [...g.offsets] })
const [SLOW, QUICK] = [copy(WALK), copy(WALK)]

/** Writes the mix of two gaits into `out`; the gaits are asked for many times a frame, so nothing is allocated */
function blend(out: Gait, a: Gait, b: Gait, k: number): Gait {
  out.reach = mix(a.reach, b.reach, k)
  out.duty = mix(a.duty, b.duty, k)
  out.lift = mix(a.lift, b.lift, k)
  // Not the mix of the two strides: the one that goes with the reach and the time down it has ended up with
  out.stride = strideOf(out.reach, out.duty)
  out.bob = mix(a.bob, b.bob, k)
  out.flex = mix(a.flex, b.flex, k)
  out.sway = mix(a.sway, b.sway, k)
  for (let i = 0; i < 4; i++) out.offsets[i] = mix(a.offsets[i], b.offsets[i], k)
  return out
}

/** Speeds, in metres a second, where the gaits give way to each other */
export const GAIT_SPEEDS = { walk: 0.25, trot: 1.5, gallop: 5.2 } as const

export const gaitName = (speed: number): 'stand' | 'walk' | 'trot' | 'gallop' =>
  speed < GAIT_SPEEDS.walk ? 'stand' : speed < GAIT_SPEEDS.trot ? 'walk' : speed < GAIT_SPEEDS.gallop ? 'trot' : 'gallop'

/** The gait for this speed, valid until the next call: walking turns into trotting and trotting into galloping without a seam */
export function gaitFor(speed: number): Gait {
  blend(SLOW, WALK, TROT, smoothstep(1.0, 2.0, speed))
  return blend(QUICK, SLOW, GALLOP, smoothstep(4.4, 6.0, speed))
}

/** How far the cycle advances for a step of `metres` */
export const cycleStep = (speed: number, metres: number) => metres / gaitFor(speed).stride

const ease = (u: number) => 0.5 - 0.5 * Math.cos(Math.PI * u)

export type Stride = { hip: Four; knee: Four; ankle: Four; lift: number; pitch: number; bend: number }

/** Where in the cycle a leg is, 0..1: stance first, then swing */
export const legPhase = (phase: number, speed: number, leg: number) => (((phase + gaitFor(speed).offsets[leg]) % 1) + 1) % 1

/** Joint angles of all four legs and the spine at one moment of the cycle; positive swings the foot back */
export function stride(out: Stride, phase: number, speed: number): Stride {
  const g = gaitFor(speed)
  for (let leg = 0; leg < 4; leg++) {
    const p = legPhase(phase, speed, leg)
    // The hind legs are a little longer and swing a little less for the same ground
    const reach = leg < 2 ? g.reach : Math.asin((Math.sin(g.reach) * LEG.fore) / LEG.hind)
    const swing = p < g.duty ? -1 : (p - g.duty) / (1 - g.duty)
    const arc = swing < 0 ? Math.sin(Math.PI * Math.min(1, p / g.duty)) : Math.sin(Math.PI * swing)
    // Down, the paw goes back at an even pace, which is not the leg turning at one
    out.hip[leg] = swing < 0 ? Math.asin(Math.sin(reach) * (-1 + (2 * p) / g.duty)) : reach - 2 * reach * ease(swing)
    out.knee[leg] = swing < 0 ? 0.12 + arc * 0.08 : 0.2 + arc * 1.25 * g.lift
    out.ankle[leg] = swing < 0 ? -0.06 * arc : arc * 0.55 * g.lift
    // Hind knees fold the other way round at the hock
    if (leg >= 2) out.ankle[leg] *= -0.6
  }
  const turn = Math.PI * 2 * phase
  // A paw on a swinging leg goes round an arc, lowest under the body: the body rides half the arc lower
  out.lift = g.bob * (1 + Math.cos(turn * 2 - 0.8)) + g.flex * 0.1 - (LEG.fore * (1 - Math.cos(g.reach))) / 2
  out.pitch = g.flex * Math.sin(turn + 0.5)
  out.bend = g.sway * Math.sin(turn)
  return out
}

/** Which legs put a foot down between two phases of the cycle (the start of stance) */
export function touchdowns(from: number, to: number, speed: number, hit: boolean[]): boolean[] {
  for (let leg = 0; leg < 4; leg++) {
    const [a, b] = [legPhase(from, speed, leg), legPhase(to, speed, leg)]
    hit[leg] = b < a - 0.4
  }
  return hit
}

export const newStride = (): Stride => ({ hip: [0, 0, 0, 0], knee: [0, 0, 0, 0], ankle: [0, 0, 0, 0], lift: 0, pitch: 0, bend: 0 })
