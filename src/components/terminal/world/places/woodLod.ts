import * as THREE from 'three'
import type { Quality } from '../../quality'

/**
 * How far off a tree is drawn in full, where the lightest one takes over from the lighter one, and how many metres a
 * hand-over takes. Small things on the snow (stumps, prints) are let go altogether past `small`. Past `sparse` a tree
 * is the sparsest there is, which only the slowest devices come to: there it is a few pixels tall.
 */
export type Reach = { near: number; far: number; sparse: number; band: number; small: number }
const NEVER = 1e6

/** From the cabin door the wood is 45 to 110 m off: on a phone nearly all of it is the lightest tree */
export const REACH: Record<Quality, Reach> = {
  high: { near: 38, far: 56, sparse: NEVER, band: 6, small: 48 },
  medium: { near: 34, far: 52, sparse: NEVER, band: 6, small: 44 },
  low: { near: 24, far: 42, sparse: NEVER, band: 5, small: 38 },
  minimal: { near: 18, far: 34, sparse: 58, band: 4, small: 30 },
}

/** How many levels of detail a tree has: full, lighter, lightest, sparsest */
export const LEVELS = 4
/** The walker may go this far before the trees are dealt out again; every level is drawn this much wider than it shows */
export const STEP = 1.5

/** Metres off between which level `level` of `levels` is seen: it fades in over the band after the first and out over the band after the second */
export function span(reach: Reach, level: number, levels = LEVELS): [number, number] {
  const cuts = [reach.near, reach.far, reach.sparse]
  return [level === 0 ? -1e6 : cuts[level - 1], level === levels - 1 ? 1e6 : cuts[level]]
}

/** Whether something `away` metres off has to be in the level seen between `from` and `to`, given how stale the count may be */
export const drawn = (away: number, [from, to]: [number, number], band: number): boolean => away > from - STEP && away < to + band + STEP

/**
 * The hand-over itself, for a fragment shader: each level is cut away pixel by pixel where the next one is filled in,
 * by a pattern fixed to the screen, so that over the band one tree turns into the other without either popping.
 * `vShow` is (how much has come in, how much has not yet gone), each 0..1.
 */
export const FADE_PARS = /* glsl */ `
  varying vec2 vShow;
  float screenDither() { return fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453); }
`
export const FADE = /* glsl */ `
  float dither = screenDither();
  if (dither >= vShow.x || dither < 1.0 - vShow.y) discard;
`
/** For a vertex shader: `at` is where the thing stands in the world. uSpan is (in from, out from, band) */
export const FADE_VERTEX_PARS = /* glsl */ `
  uniform vec3 uSpan;
  varying vec2 vShow;
`
export const fadeVertex = (at: string) => /* glsl */ `
  float offBy = distance(cameraPosition.xz, (${at}).xz);
  vShow = vec2(smoothstep(uSpan.x, uSpan.x + uSpan.z, offBy), 1.0 - smoothstep(uSpan.y, uSpan.y + uSpan.z, offBy));
`

/** One level of a stand: the mesh it is drawn from and the uniform its material reads its span from */
export type Level = { mesh: THREE.InstancedMesh; span: { value: THREE.Vector3 }; load?: THREE.InstancedBufferAttribute }

/** Something that is one mesh and is let go, all of it, past a distance: `to` says past which */
export type Passing = { mesh: THREE.Mesh; span: { value: THREE.Vector3 }; to: (reach: Reach) => number }

/** What the shaker writes a tree's load to: kept by the tree, whichever level and slot it is drawn from just now */
export class Loads {
  readonly values: Float32Array
  needsUpdate = false

  constructor(count: number) {
    this.values = new Float32Array(count * 2)
  }

  setXY(tree: number, rock: number, gone: number) {
    this.values[tree * 2] = rock
    this.values[tree * 2 + 1] = gone
    return this
  }
}

/**
 * Trees of one kind and shape, each drawn from the level its distance asks for. `levels[k]` holds the meshes of level
 * k, one for each part of the land, so that what is behind the walker is not drawn; `pick` names a tree's at a level.
 * Past `ends`, if given, the last level fades to nothing.
 */
export class Stand {
  private readonly slots: Int32Array[]
  private readonly counts: number[]
  /** Where the next load goes in each mesh of a level, while they are handed out */
  private readonly next: number[][]

  constructor(
    private readonly spots: { x: number; z: number }[],
    /** Sixteen numbers a tree */
    private readonly matrices: Float32Array,
    private readonly levels: Level[][],
    private readonly pick: (tree: number, level: number) => number,
    readonly loads: Loads | null = null,
    private readonly ends: ((reach: Reach) => number) | null = null
  ) {
    this.slots = levels.map((meshes) => new Int32Array(meshes.reduce((n, l) => n + l.mesh.instanceMatrix.count, 0)))
    this.counts = levels.map(() => 0)
    this.next = levels.map((meshes) => meshes.map(() => 0))
  }

  private spanOf(reach: Reach, level: number): [number, number] {
    const [from, to] = span(reach, level, this.levels.length)
    return [from, level === this.levels.length - 1 && this.ends ? this.ends(reach) : to]
  }

  /** Deals every tree out again for a walker at (x, z) */
  deal(x: number, z: number, reach: Reach) {
    this.levels.forEach((meshes, k) => {
      const range = this.spanOf(reach, k)
      meshes.forEach((l) => {
        l.mesh.count = 0
        l.span.value.set(range[0], range[1], reach.band)
      })
      let n = 0
      this.spots.forEach((spot, tree) => {
        if (!drawn(Math.hypot(spot.x - x, spot.z - z), range, reach.band)) return
        const { mesh } = meshes[this.pick(tree, k)]
        mesh.instanceMatrix.array.set(this.matrices.subarray(tree * 16, tree * 16 + 16), mesh.count++ * 16)
        this.slots[k][n++] = tree
      })
      this.counts[k] = n
      meshes.forEach((l) => {
        l.mesh.visible = l.mesh.count > 0
        l.mesh.instanceMatrix.needsUpdate = true
        l.mesh.computeBoundingSphere()
      })
    })
    this.carry()
  }

  /** Hands every drawn tree its load of snow; called when trees were dealt out and when a load has changed */
  carry() {
    const loads = this.loads
    if (!loads) return
    loads.needsUpdate = false
    this.levels.forEach((meshes, k) => {
      const at = this.next[k].fill(0)
      for (let i = 0; i < this.counts[k]; i++) {
        const tree = this.slots[k][i]
        const m = this.pick(tree, k)
        meshes[m].load?.setXY(at[m]++, loads.values[tree * 2], loads.values[tree * 2 + 1])
      }
      meshes.forEach((l) => {
        if (l.load) l.load.needsUpdate = true
      })
    })
  }
}

/** Every stand of the wood, dealt out again when the walker has gone a step or the device changed its mind */
export class Thinning {
  private readonly at = new THREE.Vector2(1e9, 1e9)
  private reach: Reach | null = null

  constructor(
    private readonly stands: Stand[],
    private readonly passing: Passing[] = []
  ) {}

  step(x: number, z: number, quality: Quality) {
    const reach = REACH[quality]
    if (reach === this.reach && Math.hypot(x - this.at.x, z - this.at.y) < STEP * 0.6) {
      for (const stand of this.stands) if (stand.loads?.needsUpdate) stand.carry()
      return
    }
    this.reach = reach
    this.at.set(x, z)
    for (const stand of this.stands) stand.deal(x, z, reach)
    for (const { mesh, span, to } of this.passing) {
      const ball = mesh.geometry.boundingSphere
      span.value.set(-1e6, to(reach), reach.band)
      mesh.visible = !ball || Math.hypot(ball.center.x - x, ball.center.z - z) - ball.radius < to(reach) + reach.band + STEP
    }
  }
}
