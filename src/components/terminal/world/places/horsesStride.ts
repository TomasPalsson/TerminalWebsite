import * as THREE from 'three'
import { turnAbout } from '../creatures/quadruped'

/** The joints the legs swing from, and the hooves they end in */
const TOP = /^(shoulder|thigh)/
const HOOF = /^[fr]_hoof\.?[LR]_(?!end)/

/** One leg: the bone it swings from, its hoof, how it leans mid-stride, and what was read from and written to the bone */
type Leg = { top: THREE.Object3D; hoof: THREE.Object3D; middle: number; clip: THREE.Quaternion; wrote: THREE.Quaternion }

const [FROM, TO, ACROSS, FRAME] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()]

function hoofUnder(top: THREE.Object3D): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined
  top.traverse((o) => {
    if (!found && HOOF.test(o.name)) found = o
  })
  return found
}

/**
 * A longer stride for a faster horse. The walk clip steps a fixed length; run faster than a horse can step, its
 * hooves would have to slide. So each leg is swung further from its top joint than the clip swings it, forward and
 * back alike, about where it hangs in the middle of a stride: the horse reaches, as one does at the tolt.
 */
export class Stride {
  private readonly legs: Leg[] = []

  constructor(private readonly root: THREE.Object3D) {
    root.traverse((top) => {
      if (!(top as THREE.Bone).isBone || !TOP.test(top.name)) return
      const hoof = hoofUnder(top)
      if (hoof) this.legs.push({ top, hoof, middle: 0, clip: top.quaternion.clone(), wrote: top.quaternion.clone() })
    })
  }

  /** How far forward of straight down a leg points, in radians, seen from the horse's side */
  private lean(leg: Leg): number {
    this.root.worldToLocal(leg.top.getWorldPosition(FROM))
    this.root.worldToLocal(leg.hoof.getWorldPosition(TO))
    return Math.atan2(TO.z - FROM.z, FROM.y - TO.y)
  }

  /** Learns where each leg hangs mid-stride. `pose(u)` must put the horse in its walk, `u` of the way through, 0..1. */
  learn(pose: (u: number) => void, samples = 24) {
    const seen = this.legs.map(() => [Infinity, -Infinity])
    for (let i = 0; i < samples; i++) {
      pose(i / samples)
      this.legs.forEach((leg, k) => {
        const lean = this.lean(leg)
        seen[k] = [Math.min(seen[k][0], lean), Math.max(seen[k][1], lean)]
      })
    }
    this.legs.forEach((leg, k) => (leg.middle = (seen[k][0] + seen[k][1]) / 2))
  }

  /**
   * Swings every leg `gain` times as far as its clip has it. Call after the mixer has written the clip into the
   * bones. A mixer does not write a bone again while its clip holds it still, so what was written last time is
   * taken back first.
   */
  reach(gain: number) {
    this.root.getWorldQuaternion(FRAME)
    ACROSS.set(1, 0, 0).applyQuaternion(FRAME)
    for (const leg of this.legs) {
      if (leg.top.quaternion.equals(leg.wrote)) leg.top.quaternion.copy(leg.clip)
      else leg.clip.copy(leg.top.quaternion)
      // About the horse's left, a positive turn carries a hanging leg back: so further forward is a negative one
      if (gain !== 1) turnAbout(leg.top, ACROSS, -(gain - 1) * (this.lean(leg) - leg.middle))
      leg.wrote.copy(leg.top.quaternion)
    }
  }
}
