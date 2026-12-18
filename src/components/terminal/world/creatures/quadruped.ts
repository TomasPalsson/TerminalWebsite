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
 * then forward again through the air; `lift` is 0 on the ground and rises to 1 in the middle of the swing.
 */
export function legAt(phase: number): { swing: number; lift: number } {
  const p = phase - Math.floor(phase)
  if (p < DUTY) return { swing: 1 - (2 * p) / DUTY, lift: 0 }
  const t = (p - DUTY) / (1 - DUTY)
  return { swing: -1 + 2 * smooth(t), lift: Math.sin(Math.PI * t) }
}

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

/** The first bone whose name starts with this: loaders change the punctuation in names, never the beginning */
export function boneNamed(root: THREE.Object3D, start: string): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined
  root.traverse((o) => {
    if (!found && (o as THREE.Bone).isBone && o.name.startsWith(start)) found = o
  })
  return found
}
