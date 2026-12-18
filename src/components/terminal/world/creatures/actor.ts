import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** Frames a second that clip slices are cut on; baked clips are resampled, so any rate lands between keys */
const RATE = 30

/**
 * Cuts named pieces out of one long take: models often come with a single clip in which the animal walks, then
 * stands, then eats. `pieces` gives each a name and its start and end in seconds.
 */
export function slices(take: THREE.AnimationClip, pieces: Record<string, [number, number]>): THREE.AnimationClip[] {
  return Object.entries(pieces).map(([name, [from, to]]) => THREE.AnimationUtils.subclip(take, name, Math.round(from * RATE), Math.round(to * RATE) + 1, RATE))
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
    // A skinned mesh is culled by where it stood when it was made, which is not where its bones have taken it
    this.root.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false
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

  update(dt: number) {
    this.mixer.update(dt)
  }

  dispose() {
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.root)
  }
}
