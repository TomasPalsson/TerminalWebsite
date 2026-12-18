import * as THREE from 'three'
import type { Quality } from '../../quality'
import { sceneStore } from '../../sceneStore'
import { poseEvery, thrift } from './thrift'

/** The moon's shadows are drawn this far round the walker (the square in Atmosphere reaches 24 m, 34 m to its corners) */
export const SHADOWS_TO = 36
/** The moon stands 31 degrees up: a shadow is 1.6 times as long as what throws it is high */
const SHADOW_LONG = 2.6
/** Nearer than this an animal is always posed: it may be heard, walked into, or throw its shadow past the walker's feet */
const NEAR = 5
/**
 * An animal counts as seen a good way outside the picture: this many metres, and this share of its distance more
 * (17 degrees). The eye is read before the walker has turned this frame, and one frame's turn must not get past it.
 */
const SLACK = 1
const WIDE = 0.3
/** The longest (seconds) an animal can owe its clips after being out of sight: enough for any fade to have finished */
const OWED = 1

const [BALL, AT, INVERSE, SPOT] = [new THREE.Sphere(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3()]

/** What the walker's eye takes in, this frame: where it is, the edges of the picture, and what the device can afford */
export class View {
  readonly eye = new THREE.Vector3()
  quality: Quality = 'high'
  /** Whether the moon throws shadows at all on this device */
  shadows = true
  private readonly frustum = new THREE.Frustum()

  from(camera: THREE.Camera, quality: Quality): this {
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(INVERSE.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix))
    this.eye.setFromMatrixPosition(camera.matrixWorld)
    this.quality = quality
    this.shadows = quality === 'high' || quality === 'medium'
    return this
  }

  /** Whether any of a ball is inside the picture */
  holds(centre: THREE.Vector3, radius: number): boolean {
    return this.frustum.intersectsSphere(BALL.set(centre, radius))
  }
}

const VIEW = new View()

/** The view from the walker's camera now. One is shared: use it within the frame it was asked for in. */
export const viewFrom = (camera: THREE.Camera): View => VIEW.from(camera, sceneStore.getState().quality)

/** The ball a skinned animal fits in, in its root's own frame: how high its middle is, and how far it reaches from there */
function reachOf(root: THREE.Object3D): { lift: number; radius: number } {
  root.updateMatrixWorld(true)
  INVERSE.copy(root.matrixWorld).invert()
  let [low, high, out] = [Infinity, -Infinity, 0]
  root.traverse((o) => {
    const ball = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh).boundingSphere : null
    if (!ball) return
    BALL.copy(ball).applyMatrix4(o.matrixWorld).applyMatrix4(INVERSE)
    low = Math.min(low, BALL.center.y - BALL.radius)
    high = Math.max(high, BALL.center.y + BALL.radius)
    out = Math.max(out, Math.hypot(BALL.center.x, BALL.center.z) + BALL.radius)
  })
  return low > high ? { lift: 0.5, radius: 1 } : { lift: (low + high) / 2, radius: Math.max(out, (high - low) / 2) }
}

/**
 * One animal's share of the walker's attention. Asked once a frame, after the animal's root has been put where its
 * mind has it, it answers how many seconds to pose the animal with now: none while it is out of the picture, all the
 * time it is owed on the frame it comes back (so it is never seen as it was left), and every few frames from far
 * off. It also stops the animal throwing a shadow where the moon's shadows do not reach, or where none of it could
 * fall in the picture.
 */
export class Watch {
  /** Whether it was in the picture, or near enough to it, when last asked */
  seen = false
  /** Metres from the eye when last asked */
  away = 0
  private readonly lift: number
  private readonly radius: number
  private waited = 0
  private begun = false
  private casts: boolean | null = null
  private casters: THREE.Object3D[] | null = null

  /** `root` stands in the world itself (its position is a place in the world) and may be scaled evenly */
  constructor(private readonly root: THREE.Object3D) {
    const { lift, radius } = reachOf(root)
    this.lift = lift
    this.radius = radius
  }

  take(view: View, delta: number): number {
    const size = this.root.scale.x
    const reach = this.radius * size
    AT.copy(this.root.position)
    AT.y += this.lift * size
    this.away = AT.distanceTo(view.eye)
    const shaded = view.shadows && this.away < SHADOWS_TO + reach
    const was = this.seen
    this.seen = !thrift.on || this.away < NEAR || view.holds(AT, reach * (shaded ? SHADOW_LONG : 1) + SLACK + this.away * WIDE)
    // Its shadow is looked for as far as it could fall: out of sight with that much to spare, nothing of it shows
    this.cast(shaded && this.seen)
    this.waited = Math.min(this.waited + delta, OWED)
    // The first time it is stood up whoever looks: what hangs on its pose (a nose to breathe from) has to be somewhere
    if (!this.seen && this.begun) return 0
    const every = was && this.begun && thrift.on ? poseEvery(view.quality, this.away) : 0
    if (this.waited < every - 0.004) return 0
    this.begun = true
    const due = this.waited
    this.waited = 0
    return due
  }

  /** Has the animal throw a shadow or none; told only when that changes */
  private cast(on: boolean) {
    if (on === this.casts) return
    this.casts = on
    if (!this.casters) {
      const found: THREE.Object3D[] = []
      this.root.traverse((o) => void (o.castShadow && found.push(o)))
      this.casters = found
    }
    for (const caster of this.casters) caster.castShadow = on
  }
}

/** Moves a point that rides on an animal (its nose) along with it when the animal is moved without being posed */
export function carry(point: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3) {
  point.add(SPOT.subVectors(to, from))
}
