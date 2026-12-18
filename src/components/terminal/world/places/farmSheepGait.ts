import * as THREE from 'three'
import { GAIT_RATE, SPEED, type Sheep } from './farmWander'

type Vec3 = [number, number, number]
/** `build`: wider, taller, longer than the model; `head`: how big the head is for the body */
export type Breed = { wool: Vec3; skin: Vec3; horns: boolean; scale: number; build: Vec3; head: number }

/** White, grey, brown and black; two with horns, one still a lamb. Colours multiply the model's cream fleece. */
export const BREEDS: Breed[] = [
  { wool: [1.0, 0.97, 0.9], skin: [0.95, 0.9, 0.84], horns: true, scale: 1.04, build: [1.08, 0.9, 1.0], head: 1 },
  { wool: [0.9, 0.86, 0.78], skin: [1.0, 0.96, 0.9], horns: false, scale: 0.97, build: [1.12, 0.92, 0.97], head: 1 },
  { wool: [1.08, 1.06, 1.0], skin: [1.0, 0.97, 0.93], horns: false, scale: 0.6, build: [1.0, 1.04, 0.9], head: 1.2 },
  { wool: [0.34, 0.35, 0.39], skin: [0.07, 0.065, 0.065], horns: true, scale: 1.0, build: [1.1, 0.88, 1.02], head: 1 },
  { wool: [0.56, 0.55, 0.54], skin: [0.16, 0.14, 0.13], horns: false, scale: 0.95, build: [1.05, 0.93, 0.98], head: 1.03 },
  { wool: [0.36, 0.22, 0.13], skin: [0.17, 0.1, 0.06], horns: false, scale: 1.0, build: [1.14, 0.9, 1.0], head: 1 },
  { wool: [0.24, 0.13, 0.07], skin: [0.11, 0.06, 0.035], horns: false, scale: 0.93, build: [1.06, 0.94, 1.03], head: 1 },
  { wool: [0.13, 0.12, 0.12], skin: [0.055, 0.05, 0.05], horns: false, scale: 1.02, build: [1.1, 0.91, 1.0], head: 1 },
]

/** Share of a step a foot spends on the ground: more than half, so a walking sheep always stands on two or three */
export const DUTY = 0.68
/** When in the step each foot comes down: left hind, left fore, right hind, right fore, a quarter apart */
export const LANDS = [0, 0.25, 0.5, 0.75]
/** Steps to one turn of the flock's leg phase for a grown sheep; a small one takes more, shorter steps */
const STEPS = 1.6
/** Metres a foot travels over the ground it stands on in one step, measured on the model before it is sized */
export const STRIDE = (SPEED * DUTY * Math.PI * 2) / (GAIT_RATE * STEPS)

const frac = (v: number) => v - Math.floor(v)

/** How far through its step a sheep of this size is: whole numbers are the left hind foot coming down */
export const cycleOf = (gait: number, size: number) => (gait * STEPS) / (size * Math.PI * 2)

export type Step = { along: number; lift: number }

/**
 * One foot in a step: `along` runs from half a stride ahead to half behind at an even pace while it is planted
 * (which is what keeps it from sliding), then swings forward again, `lift` 0..1 off the ground.
 */
export function step(cycle: number, lands: number, out: Step): Step {
  const u = frac(cycle - lands)
  if (u < DUTY) {
    out.along = 0.5 - u / DUTY
    out.lift = 0
    return out
  }
  const w = (u - DUTY) / (1 - DUTY)
  out.along = -0.5 + w * w * (3 - 2 * w)
  out.lift = Math.sin(Math.PI * w)
  return out
}

/** Where each foot of one sheep stands, kept from frame to frame: metres aside and ahead of where it rests, and where it last left the ground */
export type Tread = { x: number[]; z: number[]; fromX: number[]; fromZ: number[] }
export const newTread = (): Tread => ({ x: [0, 0, 0, 0], z: [0, 0, 0, 0], fromX: [0, 0, 0, 0], fromZ: [0, 0, 0, 0] })
/** A planted foot is never left further than this from where it rests, in strides */
const TETHER = 0.75
const tether = (v: number) => Math.max(-TETHER * STRIDE, Math.min(TETHER * STRIDE, v))
const TREAD: Step = { along: 0, lift: 0 }

/**
 * Feet that hold the ground they were put down on. A planted foot is left behind by exactly as far as the body has
 * gone on since the last frame (`moved`, metres on the model before it is sized) and stays where it is while the
 * body turns over it (`turned`, radians to the left; `rests` are where the feet rest under the body, [x, z]). A foot
 * in the air goes from where it lifted to where its next step begins: half a stride ahead for a sheep that is
 * `going` (0..1), under the body for one that is coming to rest. So setting off, turning and stopping are stepped,
 * not slid.
 */
export function tread(feet: Tread, cycle: number, going: number, moved: number, turned: number, rests: readonly (readonly [number, number])[], out: Pose) {
  const [sin, cos] = [Math.sin(turned), Math.cos(turned)]
  LANDS.forEach((lands, k) => {
    step(cycle, lands, TREAD)
    const [rx, rz] = rests[k]
    if (TREAD.lift === 0) {
      const [x, z] = [rx + feet.x[k], rz + feet.z[k]]
      feet.x[k] = feet.fromX[k] = tether(x * cos - z * sin - rx)
      feet.z[k] = feet.fromZ[k] = tether(x * sin + z * cos - moved - rz)
    } else {
      const through = TREAD.along + 0.5
      feet.x[k] = feet.fromX[k] * (1 - through)
      feet.z[k] = feet.fromZ[k] + (0.5 * STRIDE * going - feet.fromZ[k]) * through
    }
    out.feet[k].x = feet.x[k]
    out.feet[k].z = feet.z[k]
  })
}

/** True while some foot still stands away from where it rests: a sheep that has stopped steps until none does */
export const astride = (feet: Tread) => feet.z.some((z, k) => Math.abs(z) + Math.abs(feet.x[k]) > 0.008)

const [ALONG, SIDE] = [new THREE.Vector3(), new THREE.Vector3()]

/**
 * The middle joint of a limb of two bones `upper` and `lower` long that hangs from `root` and must end at `target`,
 * bending towards `pole`. A target too far away is reached for with a straight limb.
 */
export function bend(root: THREE.Vector3, target: THREE.Vector3, upper: number, lower: number, pole: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  ALONG.subVectors(target, root)
  const far = THREE.MathUtils.clamp(ALONG.length(), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4)
  ALONG.normalize()
  const down = (upper * upper - lower * lower + far * far) / (2 * far)
  const aside = Math.sqrt(Math.max(0, upper * upper - down * down))
  SIDE.copy(pole).addScaledVector(ALONG, -pole.dot(ALONG)).normalize()
  return out.copy(root).addScaledVector(ALONG, down).addScaledVector(SIDE, aside)
}

/** Everything a sheep's bones are told in one frame. Lengths in metres on the model before it is sized, angles in radians. */
export type Pose = {
  /** Left hind, left fore, right hind, right fore: metres aside and ahead of where it stands, metres off the ground */
  feet: { x: number; z: number; y: number }[]
  /** The trunk: sideways, rolled about its length, twisted further along the spine */
  sway: number
  roll: number
  twist: number
  /** Neck and head: turned aside, hung down, the head rolled about the nose */
  yaw: number
  pitch: number
  headRoll: number
  tail: number
  /** 0..1: jaw open, eyes shut, each ear back, chest out */
  jaw: number
  blink: number
  ears: [number, number]
  breath: number
}

export function restPose(): Pose {
  const feet = LANDS.map(() => ({ x: 0, z: 0, y: 0 }))
  return { feet, sway: 0, roll: 0, twist: 0, yaw: 0, pitch: 0, headRoll: 0, tail: 0, jaw: 0, blink: 0, ears: [0, 0], breath: 0 }
}

/** Metres a foot leaves the snow at the top of its swing */
const LIFT = 0.05
/** A now-and-then pulse: 1 for a moment every `every` seconds, else 0 */
const pulse = (t: number, every: number, long: number) => Math.max(0, 1 - Math.abs(frac(t / every) * every - long) / long)
const STEP: Step = { along: 0, lift: 0 }

/**
 * What one sheep looks like now: `t` is the world's clock, `seed` sets it apart from the others, `size` is how big it
 * is beside the model, `shuffle` 0..1 is how much it is stepping on the spot to turn round and `steps` how much leg
 * phase that has added.
 */
export function poseOf(s: Sheep, t: number, seed: number, size: number, shuffle: number, steps: number, out: Pose): Pose {
  const cycle = cycleOf(s.gait + steps, size)
  const stepping = Math.max(s.walk, shuffle)
  LANDS.forEach((lands, k) => {
    step(cycle, lands, STEP)
    out.feet[k].z = STEP.along * STRIDE * s.walk
    out.feet[k].y = STEP.lift * LIFT * stepping
  })
  const shake = s.shake * s.shake
  const wave = Math.sin(t * 26)
  out.sway = Math.sin(t * 0.31 + seed) * 0.006 * (1 - s.walk) + s.walk * 0.006 * Math.sin(cycle * Math.PI * 2)
  out.roll = s.walk * 0.025 * Math.sin(cycle * Math.PI * 2 + 0.6) + shake * 0.2 * wave
  out.twist = shake * 0.16 * Math.sin(t * 26 - 1.2)
  out.yaw = s.look
  // Carried a little lower on the move, nodding with the fore feet; nibbling when it is down at the hay
  const nod = s.walk * (0.07 + 0.025 * Math.sin(cycle * Math.PI * 4 + 1)) + s.chew * 0.012 * Math.sin(t * 10.5 + seed)
  out.pitch = s.pitch + nod
  // The jaw grinds from side to side, and the head goes a little with it
  out.headRoll = shake * 0.45 * Math.sin(t * 26 - 0.6) + s.chew * 0.045 * Math.sin(t * 5.25 + seed)
  out.tail = shake * 0.9 * wave + pulse(t + seed * 3.1, 7.3, 0.5) * 0.7 * Math.sin(t * 19)
  out.jaw = s.chew * (0.5 + 0.5 * Math.sin(t * 10.5 + seed))
  out.blink = pulse(t + seed * 1.7, 4.3 + (seed % 2), 0.09)
  out.ears[0] = Math.min(1, pulse(t + seed * 2.3, 5.9, 0.16) + shake * (0.5 + 0.5 * wave))
  out.ears[1] = Math.min(1, pulse(t + seed * 4.1, 8.7, 0.16) + shake * (0.5 - 0.5 * wave))
  out.breath = 0.5 + 0.5 * Math.sin(t * 1.85 + seed)
  return out
}
