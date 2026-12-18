import * as THREE from 'three'

/**
 * Folding a flying bird's wings by its own bones: upper arm back along the body, forearm forward again, hand back
 * over the tail, a Z seen from the side. A wing drawn in by scaling shrinks; one folded at its joints tucks.
 */

/** A turn about one of the model's own axes (x its left, y up, z its nose), in radians, as for the left wing */
export type Turn = readonly [axis: 'x' | 'y' | 'z', angle: number]
/**
 * One joint of the wing, shoulder first: its bone on either side, and the turns that take it from how it was drawn to
 * folded. `narrow`: how wide, front to back, what hangs from this bone is when folded (1 if not given). Flight
 * feathers shut like a fan, which no bone does: the wing from here out is drawn narrower instead, never shorter.
 */
export type WingJoint = { left: string; right: string; turns: readonly Turn[]; narrow?: number }

type Axis = 'x' | 'y' | 'z'
type Joint = { bone: THREE.Object3D; folded: THREE.Quaternion; from: THREE.Quaternion; wrote: THREE.Quaternion; chord: Axis; wide: number; narrow: number }

/** Which of a bone's own axes runs front to back in the wing as drawn (the model's z), given how the bone lies in the model */
export function chordOf(drawn: THREE.Quaternion): Axis {
  const along = new THREE.Vector3(0, 0, 1).applyQuaternion(drawn.clone().invert())
  const [x, y, z] = [Math.abs(along.x), Math.abs(along.y), Math.abs(along.z)]
  return x > y && x > z ? 'x' : y > z ? 'y' : 'z'
}

const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }

/** The turns as one, for the left wing or mirrored for the right: a turn about x is the same on both sides, the others are the other way */
export function turned(turns: readonly Turn[], mirrored: boolean, out = new THREE.Quaternion()): THREE.Quaternion {
  const step = new THREE.Quaternion()
  out.identity()
  for (const [axis, angle] of turns) out.premultiply(step.setFromAxisAngle(AXES[axis], mirrored && axis !== 'x' ? -angle : angle))
  return out
}

/** Both wings of one bird, folded by so much as is asked each frame */
export class Fold {
  private readonly joints: Joint[] = []

  /** `root` is the bird as it was drawn (no clip has moved it yet), `wing` its joints from the shoulder out */
  constructor(root: THREE.Object3D, wing: readonly WingJoint[]) {
    root.updateMatrixWorld(true)
    const model = root.getWorldQuaternion(new THREE.Quaternion()).invert()
    for (const mirrored of [false, true]) {
      // The joint before, as it is drawn and as it is folded, in the model's axes: each bone is folded from where its parent's fold has left it
      let before: THREE.Quaternion | null = null
      for (const joint of wing) {
        const bone = root.getObjectByName(mirrored ? joint.right : joint.left)
        if (!bone?.parent) break
        const drawn = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(model)
        const goal = turned(joint.turns, mirrored).multiply(drawn)
        const parent: THREE.Quaternion = before ?? bone.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(model)
        const [folded, chord] = [parent.clone().invert().multiply(goal), chordOf(drawn)]
        this.joints.push({ bone, folded, from: bone.quaternion.clone(), wrote: bone.quaternion.clone(), chord, wide: bone.scale[chord], narrow: joint.narrow ?? 1 })
        before = goal
      }
    }
  }

  get size(): number {
    return this.joints.length
  }

  /**
   * Folds the wings `k` of the way (0 as the clip has them, 1 shut). Called after the clip has moved the bones, or
   * without: a bone nobody has moved since the last call is folded from where the clip left it, not folded twice.
   */
  apply(k: number) {
    const share = Math.min(1, Math.max(0, k))
    for (const { bone, folded, from, wrote, chord, wide, narrow } of this.joints) {
      if (!bone.quaternion.equals(wrote)) from.copy(bone.quaternion)
      bone.quaternion.copy(from).slerp(folded, share)
      wrote.copy(bone.quaternion)
      bone.scale[chord] = wide * (1 - (1 - narrow) * share)
    }
  }
}

/** The flying owl's wing: drawn flat and straight out, three bones */
export const OWL_WING: WingJoint[] = [
  { left: 'Bone007L_Armature', right: 'Bone007R_Armature', turns: [['y', 1.3], ['z', -1.4], ['x', -0.45]] },
  { left: 'Bone008L_Armature', right: 'Bone008R_Armature', turns: [['y', -1.25], ['z', -1.4], ['x', -0.5]] },
  { left: 'Bone009L_Armature', right: 'Bone009R_Armature', turns: [['y', 1.5], ['z', -1.45], ['x', -0.3]] },
]

/** The flying gull's wing: drawn held up in a V, four bones, so it is first laid out flat and then folded as the owl's is */
export const GULL_WING: WingJoint[] = [
  { left: 'Bn-L-Wing-1_8', right: 'Bn-R-Wing-1_12', turns: [['z', -1.15], ['y', 1.5], ['z', -0.9], ['x', 0.3]] },
  { left: 'Bn-L-Wing-2_7', right: 'Bn-R-Wing-2_11', turns: [['z', -1.15], ['y', -1.5], ['z', -0.9], ['x', 0.1]], narrow: 0.4 },
  { left: 'Bn-L-Wing-3_6', right: 'Bn-R-Wing-3_10', turns: [['z', -1.15], ['y', 1.6], ['z', -0.9], ['x', 0.1]] },
  { left: 'Bn-L-Wing-4_5', right: 'Bn-R-Wing-4_9', turns: [['z', -1.15], ['y', 1.65], ['z', -0.9], ['x', 0.1]] },
]
