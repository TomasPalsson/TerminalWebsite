import * as THREE from 'three'
import { turnAbout } from '../creatures/quadruped'

/** The joints the legs swing from, and the hooves they end in */
const TOP = /^(shoulder|thigh)/
const HOOF = /^[fr]_hoof\.?[LR]_(?!end)/

/** One leg: the bone it swings from, its hoof, how far the hoof must be moved for each moment of the walk, and what was read from and written to the bone */
export type Leg = { top: THREE.Object3D; hoof: THREE.Object3D; tip: THREE.Object3D; hoofZ: Float32Array; hoofY: Float32Array; tipY: Float32Array; start: number; steps: number; shift: Float32Array; perReach: Float32Array; clip: THREE.Quaternion; wrote: THREE.Quaternion }

/** Where one leg is in its step: on the ground or, in the air, how far through its swing (0..1); and where in the round of samples that is */
export type Step = { down: boolean; through: number; at: number }

const [FROM, TO, ACROSS, FRAME] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()]
const ease = (k: number) => k * k * (3 - 2 * k)

function hoofUnder(top: THREE.Object3D): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined
  top.traverse((o) => {
    if (!found && HOOF.test(o.name)) found = o
  })
  return found
}

/** A hoof is down from where it is furthest forward to where it is furthest back: where those are in a round of samples, and what share of the round lies between */
function stanceOf(z: Float32Array) {
  let [start, end] = [0, 0]
  z.forEach((v, i) => {
    if (v > z[start]) start = i
    if (v < z[end]) end = i
  })
  const steps = (end - start + z.length) % z.length || 1
  return { start, steps, duty: steps / z.length, range: z[start] - z[end] }
}

/**
 * Hooves that hold their ground. A walk clip made by hand does not carry a planted hoof back at the one even speed
 * the ground goes by: it lingers, then hurries, and the fore and hind legs step different lengths, so whatever speed
 * the clip is run at some hoof skates. Here the walk is gone through once and every hoof's path under the body
 * measured. From then on each leg is turned from its top joint by the little that puts a planted hoof on a straight,
 * even line back, the same length of stride for all four; in the air it is eased back to the clip's own swing.
 * `reach` lengthens that line for a horse going faster than it can step, as one does at the tolt.
 */
export class Stride {
  readonly legs: Leg[] = []
  /** Metres of ground one round of the walk covers, at the size the model is baked, once `learn` has run */
  length = 0

  constructor(private readonly root: THREE.Object3D) {
    root.traverse((top) => {
      if (!(top as THREE.Bone).isBone || !TOP.test(top.name)) return
      const hoof = hoofUnder(top)
      const none = new Float32Array(0)
      // The toe is the hoof's own end, where the model has one
      const tip = hoof?.children.find((o) => /_end/.test(o.name)) ?? hoof
      if (hoof && tip) this.legs.push({ top, hoof, tip, hoofZ: none, hoofY: none, tipY: none, start: 0, steps: 0, shift: none, perReach: none, clip: top.quaternion.clone(), wrote: top.quaternion.clone() })
    })
  }

  /** Where a hoof is under its top joint, in the horse's own frame: FROM the joint, TO the hoof */
  private measure(leg: Leg) {
    this.root.worldToLocal(leg.top.getWorldPosition(FROM))
    this.root.worldToLocal(leg.hoof.getWorldPosition(TO))
  }

  /** Learns the walk. `pose(u)` must put the horse in its walk, `u` of the way through, 0..1. */
  learn(pose: (u: number) => void, samples = 48) {
    for (const leg of this.legs) [leg.hoofZ, leg.hoofY, leg.tipY] = [new Float32Array(samples), new Float32Array(samples), new Float32Array(samples)]
    for (let i = 0; i < samples; i++) {
      pose(i / samples)
      this.root.updateMatrixWorld(true)
      for (const leg of this.legs) {
        this.measure(leg)
        leg.hoofZ[i] = TO.z
        leg.hoofY[i] = TO.y
        leg.tipY[i] = this.root.worldToLocal(leg.tip.getWorldPosition(TO)).y
      }
    }
    const stances = this.legs.map((leg) => stanceOf(leg.hoofZ))
    this.length = stances.reduce((sum, s) => sum + s.range / s.duty, 0) / Math.max(1, stances.length)
    this.legs.forEach((leg, k) => this.plan(leg, stances[k]))
  }

  /** Works out, for every sample of the walk, how far the hoof has to be moved: so much whatever the reach, and so much more for each unit of it */
  private plan(leg: Leg, { start, steps, duty, range }: ReturnType<typeof stanceOf>) {
    const n = leg.hoofZ.length
    const span = this.length * duty
    const middle = leg.hoofZ[start] - range / 2
    Object.assign(leg, { start, steps, shift: new Float32Array(n), perReach: new Float32Array(n) })
    for (let j = 0; j < n; j++) {
      const i = (start + j) % n
      if (j <= steps) {
        // Down: on the line, from half a span ahead of the middle of its stride to half a span behind
        leg.shift[i] = middle - leg.hoofZ[i]
        leg.perReach[i] = (0.5 - j / steps) * span
      } else {
        // In the air: from where the line left it to where the line will want it, eased over the swing
        const through = (j - steps) / (n - steps)
        const back = 1 - 2 * ease(through)
        leg.shift[i] = (range / 2) * back
        // It leaves the ground and lands going back as fast as the ground does, not catching up with the body and stopping there
        leg.perReach[i] = (-span / 2) * (back + ((2 * (n - steps)) / steps) * through * (1 - through) * (1 - 2 * through))
      }
    }
  }

  /** Where leg `k` is in its step when the walk is `u` of the way through */
  stepOf(k: number, u: number, out: Step): Step {
    const leg = this.legs[k]
    const n = leg.shift.length
    out.at = (u - Math.floor(u)) * n
    const since = n ? (out.at - leg.start + n) % n : 0
    out.down = since <= leg.steps
    out.through = out.down ? 0 : (since - leg.steps) / (n - leg.steps)
    return out
  }

  /** What stands in the top joints now is what was written by hand: said by whoever turns them further after `reach` */
  keep() {
    for (const leg of this.legs) leg.wrote.copy(leg.top.quaternion)
  }

  /** The moment of the walk, 0..1, at which the hooves stand nearest to where they are right now: the one to start walking from */
  nearest(): number {
    let [best, least] = [0, Infinity]
    const n = this.legs[0]?.hoofZ.length ?? 0
    this.root.updateMatrixWorld(true)
    const now = this.legs.map((leg) => {
      this.measure(leg)
      return TO.z
    })
    for (let i = 0; i < n; i++) {
      const off = this.legs.reduce((sum, leg, k) => sum + (leg.hoofZ[i] + leg.shift[i] + leg.perReach[i] - now[k]) ** 2, 0)
      if (off < least) [best, least] = [i, off]
    }
    return n ? best / n : 0
  }

  /**
   * Puts the hooves on their lines: the walk is `u` of the way through (0..1), `gain` times its own length of stride,
   * and `weight` of the pose is the walk's (less while it fades in or out). Call after the mixer has written the clip
   * into the bones. A mixer does not write a bone again while its clip holds it still, so what was written last time
   * is taken back first.
   */
  reach(gain: number, u = 0, weight = 1) {
    this.root.getWorldQuaternion(FRAME)
    ACROSS.set(1, 0, 0).applyQuaternion(FRAME)
    for (const leg of this.legs) {
      if (leg.top.quaternion.equals(leg.wrote)) leg.top.quaternion.copy(leg.clip)
      else leg.clip.copy(leg.top.quaternion)
      const n = leg.shift.length
      if (n > 0 && weight > 0) {
        const at = (u - Math.floor(u)) * n
        const [i, k] = [Math.floor(at) % n, at - Math.floor(at)]
        const j = (i + 1) % n
        const move = weight * (leg.shift[i] + (leg.shift[j] - leg.shift[i]) * k + gain * (leg.perReach[i] + (leg.perReach[j] - leg.perReach[i]) * k))
        this.measure(leg)
        const [ahead, drop] = [TO.z - FROM.z, FROM.y - TO.y]
        // The leg turns as one piece, so its hoof goes round a circle: the turn that carries it `move` further forward.
        // About the horse's left, a positive turn carries a hanging leg back: so further forward is a negative one
        const long = Math.hypot(ahead, drop) || 1
        turnAbout(leg.top, ACROSS, Math.atan2(ahead, drop) - Math.asin(Math.max(-1, Math.min(1, (ahead + move) / long))))
      }
      leg.wrote.copy(leg.top.quaternion)
    }
  }
}
