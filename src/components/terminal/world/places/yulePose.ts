import * as THREE from 'three'
import type { Rig } from './yuleFigure'

/**
 * How a lad holds himself, as a handful of angles (radians) that the bones are set from. Arms, legs and elbows are
 * positive forwards, knees positive bent, `lean` tips him forward at the belt, `out` lifts an arm away from his side.
 */
export const CHANNELS = [
  'lean', 'sway', 'twist', 'headYaw', 'headPitch', 'headRoll', 'armL', 'outL', 'elbowL', 'armR', 'outR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR', 'splay', 'hop',
] as const
export type Channel = (typeof CHANNELS)[number]
export type Pose = Record<Channel, number>

export const atEase = (): Pose => Object.fromEntries(CHANNELS.map((name) => [name, 0])) as Pose

/** What each lad is caught doing */
export type Motion = 'stiff' | 'froth' | 'pan' | 'lick' | 'scrape' | 'bowl' | 'slam' | 'skyr' | 'gnaw' | 'peer' | 'sniff' | 'hook' | 'candle'

const { sin, cos, max, min, PI } = Math
const smooth = (lo: number, hi: number, v: number) => {
  const t = min(1, max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
/** 1 between `from` and `to` of a round that goes 0..1, easing in and out over `edge` */
const during = (round: number, from: number, to: number, edge = 0.08) => smooth(from - edge, from + edge, round) * (1 - smooth(to - edge, to + edge, round))

/** Seconds a door stands in each part of Hurðaskellir's round: creeping open, held, flung shut, and his glee after */
export const SLAM = { round: 5.2, opens: 1.7, held: 2.3, shut: 2.42 } as const
/** How far he pulls the door open, radians */
const AJAR = 1.05

/** How far the door stands open `t` seconds into his mischief, radians: slowly out, a pause, and shut in a blink */
export function doorAjar(t: number): number {
  const at = ((t % SLAM.round) + SLAM.round) % SLAM.round
  if (at < SLAM.opens) return AJAR * smooth(0, SLAM.opens, at)
  if (at < SLAM.held) return AJAR
  return at < SLAM.shut ? AJAR * (1 - ((at - SLAM.held) / (SLAM.shut - SLAM.held)) ** 2) : 0
}

/** Bent over something on the ground or in a tub, a hand going down into it and up to his mouth */
function scooping(p: Pose, t: number, low: number) {
  const round = (t / 2.6) % 1
  const up = during(round, 0.42, 0.86)
  p.lean = (0.3 + 0.55 * low) * (1 - 0.75 * up)
  p.armR = 0.75 + 0.5 * up
  p.elbowR = 0.25 + 1.95 * up
  p.armL = 0.7 + 0.2 * low
  p.elbowL = 0.5
  p.outL = 0.25
  p.headPitch = 0.25 - 0.45 * up + 0.07 * up * sin(t * 15)
  p.legL = p.legR = 0.25 * low
  p.kneeL = p.kneeR = 0.6 * low
}

const MOTIONS: Record<Motion, (p: Pose, t: number) => void> = {
  // Peg-legged: nothing bends, so he rocks from one leg to the other, a staff in his fist
  stiff: (p, t) => {
    const beat = t * 4.2
    p.legL = 0.42 * sin(beat)
    p.legR = -0.42 * sin(beat)
    p.sway = 0.17 * cos(beat)
    p.armR = 0.14 + 0.06 * sin(beat)
    p.elbowR = 0.16
    p.outL = 0.3
    p.armL = -0.3 * sin(beat)
    p.headRoll = -0.1 * cos(beat)
  },
  froth: (p, t) => scooping(p, t, 1),
  skyr: (p, t) => scooping(p, t * 1.25, 0.25),
  // The pan held up in one hand, the other scraping it out, then a finger licked
  pan: (p, t) => {
    const licks = during((t / 3.4) % 1, 0.7, 0.95)
    p.armR = 0.85
    p.elbowR = 0.7
    p.armL = 1.0 + 0.3 * licks
    p.elbowL = 1.2 + 0.9 * licks + 0.3 * (1 - licks) * sin(t * 11)
    p.outL = -0.25
    p.headPitch = 0.32 - 0.4 * licks
    p.lean = 0.1
  },
  // The long spoon drawn through his mouth, eyes shut, then a look round to see who saw
  lick: (p, t) => {
    const round = (t / 4.2) % 1
    const licks = during(round, 0.05, 0.6)
    p.armR = 0.9 + 0.08 * sin(t * 5) * licks
    p.elbowR = 0.95 + 0.35 * licks
    p.headPitch = -0.28 * licks
    p.headRoll = 0.12 * sin(t * 5) * licks
    p.headYaw = 0.7 * (1 - licks) * sin((round - 0.6) * 2.5 * PI * 2)
    p.armL = -0.2
    p.lean = -0.06 * licks
  },
  // On his knees, head and both arms down in the pot
  scrape: (p, t) => {
    p.legL = p.legR = 0.35
    p.kneeL = p.kneeR = 1.9
    p.lean = 0.95 + 0.06 * sin(t * 3.1)
    p.armL = 1.0 + 0.2 * sin(t * 7)
    p.armR = 1.0 - 0.2 * sin(t * 7)
    p.elbowL = p.elbowR = 0.35
    p.headPitch = 0.3 + 0.15 * during((t / 3) % 1, 0.6, 0.9) * sin(t * 13)
  },
  // Sat in the snow with the bowl in both hands, tipping it up over his face
  bowl: (p, t) => {
    const tips = during((t / 3.6) % 1, 0.35, 0.85)
    p.legL = p.legR = 1.45
    p.kneeL = p.kneeR = 0.15
    p.splay = 0.28
    p.lean = -0.12 - 0.16 * tips
    p.armL = p.armR = 0.95 + 0.25 * tips
    p.elbowL = p.elbowR = 1.35 + 0.5 * tips
    p.outL = p.outR = -0.3
    p.headPitch = 0.2 - 0.6 * tips
  },
  // He draws the door open on tiptoe, waits, flings it shut with both hands and dances
  slam: (p, t) => {
    const at = ((t % SLAM.round) + SLAM.round) % SLAM.round
    const pulls = doorAjar(t) / AJAR
    const glee = smooth(SLAM.shut, SLAM.shut + 0.15, at) * (1 - smooth(SLAM.round - 0.9, SLAM.round - 0.2, at))
    p.armR = 1.35 - 0.5 * pulls + 0.9 * glee
    p.elbowR = 0.3 + 0.7 * pulls
    p.armL = 0.5 * pulls + 1.9 * glee
    p.elbowL = 0.4 * pulls + 0.5 * glee
    p.outL = p.outR = 0.5 * glee
    p.lean = 0.3 - 0.4 * pulls - 0.1 * glee
    p.twist = -0.3 * pulls
    p.headYaw = 0.5 * pulls * sin(t * 2.2)
    p.hop = 0.09 * glee * Math.abs(sin(at * 9))
    p.legL = 0.5 * glee * max(0, sin(at * 9))
    p.legR = 0.5 * glee * max(0, -sin(at * 9))
    p.kneeL = 2 * p.legL
    p.kneeR = 2 * p.legR
  },
  // Astride the ridge, a string of sausages held up over his open mouth
  gnaw: (p, t) => {
    const bites = during((t / 2.8) % 1, 0.3, 0.8)
    p.legL = p.legR = 0.5
    p.kneeL = p.kneeR = 0.9
    p.splay = 0.85
    p.armR = 2.3 - 0.35 * bites
    p.elbowR = 0.5 + 0.5 * bites
    p.armL = 1.2
    p.elbowL = 1.5
    p.headPitch = -0.5 + 0.1 * bites * sin(t * 12)
    p.lean = -0.1
  },
  // On tiptoe at the glass, hands cupped round his eyes, shifting from pane to pane
  peer: (p, t) => {
    p.armL = p.armR = 1.3
    p.elbowL = p.elbowR = 1.85
    p.outL = p.outR = 0.3
    p.lean = 0.16
    p.hop = 0.03 + 0.025 * sin(t * 1.7)
    p.headYaw = 0.4 * sin(t * 0.8)
    p.sway = 0.1 * sin(t * 0.8)
    p.headPitch = -0.1
  },
  // Nose first along the crack of the door, hands behind his back, in quick little sniffs
  sniff: (p, t) => {
    const sniffs = during((t / 2.2) % 1, 0.1, 0.6)
    p.lean = 0.5 - 0.3 * sin(t * 0.7)
    p.headPitch = -0.45 + 0.09 * sniffs * sin(t * 17)
    p.headYaw = 0.25 * sin(t * 0.9)
    p.armL = p.armR = -0.55
    p.elbowL = p.elbowR = 0.5
    p.outL = p.outR = -0.2
    p.legL = p.legR = 0.2
    p.kneeL = p.kneeR = 0.45
  },
  // Both hands on the pole, jigging the hook up and down in the chimney
  hook: (p, t) => {
    const jig = sin(t * 2.3) * (0.6 + 0.4 * sin(t * 0.5))
    p.armR = 1.35 + 0.28 * jig
    p.elbowR = 0.55 - 0.2 * jig
    p.armL = 1.05 + 0.28 * jig
    p.elbowL = 0.95 - 0.2 * jig
    p.outL = -0.35
    p.lean = 0.22 + 0.08 * jig
    p.headPitch = 0.25
  },
  // The stolen candle held out before him, the other hand cupped round its flame
  candle: (p, t) => {
    p.armR = 1.05
    p.elbowR = 0.75
    p.armL = 0.95
    p.elbowL = 1.2
    p.outL = -0.45
    p.headPitch = 0.12 + 0.04 * sin(t * 1.3)
    p.headYaw = 0.35 * sin(t * 0.7)
    p.lean = 0.08
  },
}

/** Scurrying: short legs going like anything, arms pumping, bent into it */
function running(p: Pose, stride: number) {
  const beat = stride * PI * 2
  p.legL = 0.85 * sin(beat)
  p.legR = -0.85 * sin(beat)
  p.kneeL = 0.5 + 0.7 * max(0, -cos(beat))
  p.kneeR = 0.5 + 0.7 * max(0, cos(beat))
  p.lean = 0.32
  p.sway = 0.08 * cos(beat)
  p.hop = 0.03 * Math.abs(cos(beat))
}

/** Down on his heels behind something, arms round his knees */
function crouched(p: Pose) {
  p.legL = p.legR = 1.3
  p.kneeL = p.kneeR = 2.35
  p.lean = 0.5
  p.armL = p.armR = 0.9
  p.elbowL = p.elbowR = 0.9
  p.headPitch = -0.3
}

const [BUSY, MOVING, DOWN] = [atEase(), atEase(), atEase()]
const HELD = new Set<Channel>(['armL', 'outL', 'elbowL', 'armR', 'outR', 'elbowR'])

/** What the pose is made from: his mischief and how far into it, how fast he goes and where his legs are in their round, and how far down he has ducked */
export type Stance = { motion: Motion; work: number; speed: number; stride: number; crouch: number; peek: number; gaze: number }

/** Writes into `out` the pose to head for. Arms keep what they hold while he runs: half the mischief stays in them. */
export function poseFor(stance: Stance, out: Pose): Pose {
  for (const name of CHANNELS) BUSY[name] = MOVING[name] = DOWN[name] = 0
  MOTIONS[stance.motion](BUSY, stance.work)
  running(MOVING, stance.stride)
  crouched(DOWN)
  // The stiff-legged one runs as he walks
  const moving = stance.motion === 'stiff' ? 0 : smooth(0.15, 0.9, stance.speed)
  for (const name of CHANNELS) {
    // Arms keep hold of what they carry while he runs
    const run = HELD.has(name) ? BUSY[name] : MOVING[name]
    const stood = BUSY[name] + (run - BUSY[name]) * moving
    out[name] = stood + (DOWN[name] - stood) * stance.crouch
  }
  // The empty hand pumps
  out.armL -= 0.6 * moving * (1 - stance.crouch) * sin(stance.stride * PI * 2)
  // Peeking he leans out to one side and looks at whoever is there
  out.sway += 0.28 * stance.peek
  out.headRoll += -0.2 * stance.peek
  out.headYaw += stance.gaze
  return out
}

/** Thigh and shin, metres, and the height of his hips when he stands */
const [THIGH, SHIN, HIPS, SEAT] = [0.18, 0.22, 0.4, 0.13]

/** How far his hips come down for his feet to stay on the ground, metres (never positive) */
export function settle(p: Pose): number {
  const reach = (leg: number, knee: number) => THIGH * cos(leg) * cos(p.splay) + SHIN * cos(leg - knee)
  return max(SEAT, reach(p.legL, p.kneeL), reach(p.legR, p.kneeR)) - HIPS
}

const damp = THREE.MathUtils.damp

/** Moves the lad's pose towards `goal` (quickly: he is a nimble old thing) and sets his bones from it */
export function apply(rig: Rig, now: Pose, goal: Pose, dt: number, rate = 14) {
  for (const name of CHANNELS) now[name] = damp(now[name], goal[name], rate, dt)
  const b = rig.bones
  b.hips.position.y = HIPS + settle(now) + now.hop
  b.hips.rotation.set(0, now.twist * 0.5, now.sway)
  b.chest.rotation.set(now.lean, now.twist * 0.5, -now.sway * 0.5)
  b.head.rotation.set(now.headPitch - now.lean * 0.45, now.headYaw, now.headRoll)
  b.armL.rotation.set(-now.armL, 0, now.outL)
  b.armR.rotation.set(-now.armR, 0, -now.outR)
  b.foreL.rotation.set(-now.elbowL, 0, 0)
  b.foreR.rotation.set(-now.elbowR, 0, 0)
  b.legL.rotation.set(-now.legL, 0, now.splay)
  b.legR.rotation.set(-now.legR, 0, -now.splay)
  b.shinL.rotation.set(now.kneeL, 0, 0)
  b.shinR.rotation.set(now.kneeR, 0, 0)
}
