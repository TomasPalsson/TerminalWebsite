import * as THREE from 'three'

/**
 * Walking for four-legged models that came without a walk. The clip that is playing (standing, mostly) stays; on top
 * of it each leg is swung from its shoulder or hip and folded while it is in the air.
 */

/** Share of a step a foot spends on the ground */
const DUTY = 0.6

const smooth = (t: number) => t * t * (3 - 2 * t)

/**
 * Where a leg is in its step. `swing` runs from +1 (reaching forward) back to −1 while the foot is down and pushes,
 * then forward again through the air; `lift` is 0 on the ground and rises to 1 in the middle of the swing. `duty` is
 * the share of the step the foot is down for.
 */
export function legAt(phase: number, duty = DUTY): { swing: number; lift: number } {
  const p = phase - Math.floor(phase)
  if (p < duty) return { swing: 1 - (2 * p) / duty, lift: 0 }
  const t = (p - duty) / (1 - duty)
  return { swing: -1 + 2 * smooth(t), lift: Math.sin(Math.PI * t) }
}

/**
 * Feet that keep their ground. While a foot is down the body goes on by `stride * duty`, and a leg `long` swung
 * from its top by `reach` either way carries its foot `2 * long * sin(reach)`: the two have to be the same or the
 * foot skates. A short leg cannot reach far (`widest`, radians), so at a long stride the feet are down for less of
 * the step, as they are on anything that runs. This is the share of the step they are down for.
 */
export function dutyFor(stride: number, long: number, widest = 0.6): number {
  return Math.min(DUTY, (2 * long * Math.sin(widest)) / stride)
}

/** How far the leg swings either way, radians, for its foot to keep its ground */
export function reachFor(stride: number, duty: number, long: number): number {
  return Math.asin(Math.min(1, (stride * duty) / (2 * long)))
}

/** The turn of a leg at `swing` of the way (−1..1) through a `reach`: the one that carries the foot back at an even pace, not the leg round at one */
export const swingTo = (swing: number, reach: number) => Math.asin(swing * Math.sin(reach))

/** Order of the legs everywhere here: left fore, right fore, left hind, right hind */
export type Legs<T> = [T, T, T, T]

const WALK: Legs<number> = [0.25, 0.75, 0, 0.5]
const TROT: Legs<number> = [0.5, 1, 0, 0.5]
const GALLOP: Legs<number> = [0.58, 0.7, 0, 0.12]

/**
 * When each leg starts its step, as a share of the cycle. At a walk every foot lands on its own beat; as the pace
 * rises the diagonals close up until they land together, which is a trot; faster still the hind feet land nearly
 * together and then the fore feet, which is a gallop. `trot` and `gallop` each run from 0 to 1.
 */
export function legBeats(trot: number, gallop = 0): Legs<number> {
  const [k, g] = [Math.min(1, Math.max(0, trot)), Math.min(1, Math.max(0, gallop))]
  return WALK.map((walk, leg) => {
    const paced = walk + (TROT[leg] - walk) * k
    return paced + (GALLOP[leg] - paced) * g
  }) as Legs<number>
}

const [PARENT, TURN, AXIS] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Vector3()]

/**
 * Turns a bone about an axis given in the world, on top of whatever its clip has it doing.
 * Call after the mixer has updated, parents before children.
 */
export function turnAbout(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone?.parent || angle === 0) return
  bone.parent.getWorldQuaternion(PARENT)
  AXIS.copy(axis).applyQuaternion(PARENT.invert())
  bone.quaternion.premultiply(TURN.setFromAxisAngle(AXIS, angle))
}

const [SPOT, TIP] = [new THREE.Vector3(), new THREE.Vector3()]

/**
 * Moves a bone straight up in the world by `metres` (down when negative), whichever way its parents are turned. A
 * straight leg swung from its top carries its paw round an arc, highest at either end of the step; letting the top
 * joint down by that little keeps a paw on the ground the whole time it is planted, and nobody sees a shoulder move
 * a centimetre. The bone's world matrix must be fresh; put the bone back where its clip had it before the next frame.
 */
export function shiftUp(bone: THREE.Object3D | undefined, metres: number) {
  if (!bone?.parent || metres === 0) return
  bone.getWorldPosition(SPOT)
  SPOT.y += metres
  bone.position.copy(bone.parent.worldToLocal(SPOT))
}

/** A leg as it hangs: how far its paw is below its top joint, and how far ahead of it, metres */
export type Hang = { drop: number; ahead: number }

/** Measures a leg as its clip has it, in the world: the nose points along (`sin`, `cos`) of the heading. Fresh matrices needed */
export function hangOf(top: THREE.Object3D | undefined, paw: THREE.Object3D | undefined, sin: number, cos: number, out: Hang): Hang {
  if (!top || !paw) return Object.assign(out, { drop: 0, ahead: 0 })
  top.getWorldPosition(SPOT)
  paw.getWorldPosition(TIP)
  out.drop = SPOT.y - TIP.y
  out.ahead = (TIP.x - SPOT.x) * sin + (TIP.z - SPOT.z) * cos
  return out
}

/**
 * How much higher the paw rides when its leg is swung `turn` radians back from where it hangs (forward when
 * negative). A paw that hangs ahead of its top joint is not at the bottom of its arc to begin with, so it rises on
 * the way back and dips on the way forward: both are in this.
 */
export const arcRise = (hang: Hang, turn: number) => hang.drop * (1 - Math.cos(turn)) + hang.ahead * Math.sin(turn)

/** The first bone whose name starts with this: loaders change the punctuation in names, never the beginning */
export function boneNamed(root: THREE.Object3D, start: string): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined
  root.traverse((o) => {
    if (!found && (o as THREE.Bone).isBone && o.name.startsWith(start)) found = o
  })
  return found
}
