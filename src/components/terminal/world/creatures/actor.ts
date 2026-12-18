import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** One track between two moments of a take, with a key of its own at each end whatever keys the take has there */
function cut(track: THREE.KeyframeTrack, from: number, to: number): THREE.KeyframeTrack {
  const size = track.getValueSize()
  // Read straight across the gap between the take's keys; a stepped track keeps its steps
  const reader = track.getInterpolation() === THREE.InterpolateDiscrete ? track.InterpolantFactoryMethodDiscrete() : track.InterpolantFactoryMethodLinear()
  const times = [0]
  const values = Array.from(reader.evaluate(from) as ArrayLike<number>)
  track.times.forEach((t, i) => {
    if (t <= from + 1e-4 || t >= to - 1e-4) return
    times.push(t - from)
    for (let k = 0; k < size; k++) values.push(track.values[i * size + k])
  })
  times.push(to - from)
  values.push(...Array.from(reader.evaluate(to) as ArrayLike<number>))
  const piece = track.clone()
  piece.times = Float32Array.from(times)
  piece.values = Float32Array.from(values)
  return piece
}

/**
 * Cuts named pieces out of one long take: models often come with a single clip in which the animal walks, then
 * stands, then eats. `pieces` gives each a name and its start and end in seconds. A bone that holds still has few
 * keys in a thinned take, perhaps none inside a piece, so each end of every track is read off the take itself:
 * without that the bone falls back to how the model was drawn, a standing bird with its wings out.
 */
export function slices(take: THREE.AnimationClip, pieces: Record<string, [number, number]>): THREE.AnimationClip[] {
  return Object.entries(pieces).map(([name, [from, to]]) => new THREE.AnimationClip(name, to - from, take.tracks.map((track) => cut(track, from, to))))
}

/** The ball each model's skin fits in as it was drawn, by its shape: every copy of the model is measured once */
const BALLS = new WeakMap<THREE.BufferGeometry, THREE.Sphere>()
/** Room in that ball for what the bones do afterwards: a neck let down to graze, a leg flung out, a roll in the snow */
const ROOM = 1.6

/**
 * Gives a skinned mesh a ball to be culled by. Left to itself it is culled by where its shape lay before any bone
 * moved it, which is wrong; measured afresh every frame it would cost more than drawing it. So: a fixed ball round
 * the animal as it stands, with room to move, which follows the mesh and so the root. `root` must have its matrices.
 */
function bound(mesh: THREE.SkinnedMesh) {
  let ball = BALLS.get(mesh.geometry)
  if (!ball) {
    // By its bones as they stand; a shape nobody has tied to bones yet lies where it was drawn
    if (mesh.geometry.attributes.skinIndex) mesh.computeBoundingSphere()
    else mesh.geometry.computeBoundingSphere()
    ball = (mesh.boundingSphere ?? mesh.geometry.boundingSphere ?? new THREE.Sphere()).clone()
    ball.radius *= ROOM
    BALLS.set(mesh.geometry, ball)
  }
  mesh.boundingSphere = ball.clone()
  mesh.frustumCulled = true
}

/**
 * One animal on stage: its own copy of a skinned model and the clip it is in the middle of. Several actors can share
 * one download; geometry, textures and materials stay shared, bones do not.
 */
export class Actor {
  readonly root: THREE.Object3D
  readonly mixer: THREE.AnimationMixer
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private now: THREE.AnimationAction | null = null

  constructor(model: Model, clips: THREE.AnimationClip[] = model.animations) {
    this.root = cloneSkinned(model.scene)
    this.mixer = new THREE.AnimationMixer(this.root)
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip))
    this.root.updateMatrixWorld(true)
    this.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) bound(o as THREE.SkinnedMesh)
    })
  }

  get playing(): string | null {
    return this.now?.getClip().name ?? null
  }

  has(name: string): boolean {
    return this.actions.has(name)
  }

  /** Goes over to a clip, blending from whatever was playing. Asking for the one already playing changes nothing. */
  play(name: string, { fade = 0.3, once = false, from = 0 }: { fade?: number; once?: boolean; from?: number } = {}): this {
    const next = this.actions.get(name)
    if (!next || next === this.now) return this
    next.reset()
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity)
    next.clampWhenFinished = once
    next.time = from * next.getClip().duration
    next.play()
    if (this.now && fade > 0) this.now.crossFadeTo(next, fade, false)
    else this.now?.stop()
    this.now = next
    return this
  }

  /** How fast the clip runs: a walk is paced to the ground covered, so the feet do not slide */
  pace(speed: number): this {
    if (this.now) this.now.timeScale = speed
    return this
  }

  /** 0..1 through the clip now playing */
  get progress(): number {
    return this.now ? this.now.time / this.now.getClip().duration : 0
  }

  /** 0..1 through a clip by name, whether it is the one playing or one still fading out */
  phaseOf(name: string): number {
    const action = this.actions.get(name)
    return action ? action.time / action.getClip().duration : 0
  }

  /** How much of the pose is this clip's right now, 0..1: less than all of it while it fades in or out */
  weightOf(name: string): number {
    const action = this.actions.get(name)
    return action?.isRunning() ? action.getEffectiveWeight() : 0
  }

  update(dt: number) {
    this.mixer.update(dt)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
  }
}
