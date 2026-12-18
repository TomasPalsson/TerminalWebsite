import * as THREE from 'three'
import type { Quality } from '../quality'
import { coverSpots, patchesOf, PATCH, type Patches } from './groundCoverSpots'
import { stalksGeometry, tuftGeometry } from './groundCoverShapes'
import { WIND } from './heath'
import { groundAt } from './terrain'
import { worldUniforms } from './worldUniforms'

/**
 * Frozen grass round the walker: of all the spots on the land (groundCoverSpots.ts) only those within a ring are
 * drawn, dealt out again when the walker has gone a step, as the trees are (places/woodLod.ts). Each tuft grows out
 * of the snow over the last metres of the ring, in the shader, so nothing appears or goes at once; and where the
 * grass stands thicker than a device may draw, the ring draws in rather than leave gaps.
 */

/** How far the grass is drawn, how many metres it takes to grow in, how many of each a device may draw, and the share of spots it uses */
export type Cover = { reach: number; band: number; tufts: number; stalks: number; share: number }

/** On high: 420 tufts of 48 triangles and 60 clumps of stalks of 66, a little over 24k, in two draw calls */
export const COVER: Record<Quality, Cover> = {
  high: { reach: 30, band: 8, tufts: 420, stalks: 60, share: 1 },
  medium: { reach: 26, band: 7, tufts: 300, stalks: 44, share: 0.8 },
  low: { reach: 20, band: 6, tufts: 170, stalks: 24, share: 0.55 },
  minimal: { reach: 11, band: 4, tufts: 40, stalks: 0, share: 0.3 },
}

/** The walker may go this far before the ring is dealt again; it is dealt this much wider than it shows */
export const STEP = 1.5
/** Distances are counted in rungs this wide when the ring has to draw in */
const RUNG = 0.5

/** One kind of thing in the ring: its spots and the mesh they are drawn from */
export type Dealt = { patches: Patches; mesh: THREE.InstancedMesh; most: (cover: Cover) => number }

const rungs = new Int32Array(128)

/** How far out `most` of the spots within `reach` of (x, z) lie: `reach` itself if there are no more than that */
export function reachFor(patches: Patches, x: number, z: number, reach: number, share: number, most: number): number {
  rungs.fill(0)
  let all = 0
  eachNear(patches, x, z, reach, share, (_, away) => {
    rungs[Math.min(rungs.length - 1, Math.floor(away / RUNG))]++
    all++
  })
  if (all <= most) return reach
  let within = 0
  for (let r = 0; r < rungs.length; r++) {
    within += rungs[r]
    if (within > most) return r * RUNG
  }
  return reach
}

/** Calls `found` with every spot of the kind within `reach` of (x, z) whose lot lets it be drawn */
function eachNear(patches: Patches, x: number, z: number, reach: number, share: number, found: (spot: number, away: number) => void) {
  const { at, lot, starts, across } = patches
  const half = (across * PATCH) / 2
  const square = (v: number) => Math.min(across - 1, Math.max(0, Math.floor((v + half) / PATCH)))
  for (let j = square(z - reach); j <= square(z + reach); j++)
    for (let i = square(x - reach); i <= square(x + reach); i++)
      for (let k = starts[j * across + i]; k < starts[j * across + i + 1]; k++) {
        if (lot[k] >= share) continue
        const away = Math.hypot(at[k * 2] - x, at[k * 2 + 1] - z)
        if (away < reach) found(k, away)
      }
}

/** The ring itself: what it draws, and the uniform its shader reads how far it reaches from (x: grown in full to here, y: nothing past here) */
export class Ring {
  private readonly at = new THREE.Vector2(1e9, 1e9)
  private cover: Cover | null = null

  constructor(
    readonly dealt: Dealt[],
    readonly reach: { value: THREE.Vector2 }
  ) {}

  /** Once a frame: deals again when the walker has gone a step or the device has changed its mind */
  step(x: number, z: number, quality: Quality) {
    const cover = COVER[quality]
    if (cover === this.cover && Math.hypot(x - this.at.x, z - this.at.y) < STEP * 0.6) return
    this.cover = cover
    this.at.set(x, z)
    this.deal(x, z, cover)
  }

  deal(x: number, z: number, cover: Cover) {
    // Drawn in as far as the thickest kind needs, so that neither is cut off where it could be seen
    let reach = cover.reach
    for (const { patches, most } of this.dealt) if (most(cover) > 0) reach = Math.min(reach, reachFor(patches, x, z, cover.reach, cover.share, most(cover)))
    const band = Math.min(cover.band, reach * 0.4)
    this.reach.value.set(reach - band - STEP, reach - STEP)
    const y = groundAt(x, z)
    for (const { patches, mesh, most } of this.dealt) {
      const room = Math.min(most(cover), mesh.instanceMatrix.count)
      let n = 0
      eachNear(patches, x, z, reach, cover.share, (spot) => {
        if (n < room) mesh.instanceMatrix.array.set(patches.matrices.subarray(spot * 16, spot * 16 + 16), n++ * 16)
      })
      mesh.count = n
      mesh.visible = n > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.boundingSphere ??= new THREE.Sphere()
      mesh.boundingSphere.set(mesh.boundingSphere.center.set(x, y, z), reach + 10)
    }
  }
}

const VERTEX_PARS = /* glsl */ `
  attribute float aBend;
  uniform float uTime, uStorm, uWind;
  uniform vec2 uReach;
`

/** Each thing grows out of the snow over the last metres of the ring */
const GROW = /* glsl */ `
  #include <begin_vertex>
  vec3 rootAt = instanceMatrix[3].xyz;
  float grown = 1.0 - smoothstep(uReach.x, uReach.y, distance(cameraPosition.xz, rootAt.xz));
  transformed *= vec3(0.5 + 0.5 * grown, grown, 0.5 + 0.5 * grown);
`

/** It leans downwind, more the higher up, and shivers in the gusts the trees sway in (places/woodShader.ts) */
const SWAY = /* glsl */ `
  vec4 mvPosition = instanceMatrix * vec4(transformed, 1.0);
  float dice = fract(sin(dot(rootAt.xz, vec2(12.9898, 78.233))) * 43758.5453);
  float gust = 0.6 + 0.4 * sin(uTime * 0.23 + rootAt.x * 0.045 - rootAt.z * 0.03);
  float shiver = sin(uTime * 1.9 + dice * 6.28 + rootAt.x * 0.7) * 0.6 + sin(uTime * 4.3 + dice * 40.0 + position.y * 9.0) * 0.4;
  float give = aBend * length(instanceMatrix[1].xyz) * grown * (0.022 * uWind + 0.09 * uStorm);
  mvPosition.xz += vec2(${WIND[0].toFixed(2)}, ${WIND[1].toFixed(2)}) * (0.8 + shiver * gust) * give;
  mvPosition = modelViewMatrix * mvPosition;
  gl_Position = projectionMatrix * mvPosition;
`

/** Seen from either side a blade is lit the same, and the aurora lights it as it does the snow it stands in */
const FACING = /* glsl */ `
  #ifdef DOUBLE_SIDED
    normal *= faceDirection;
  #endif
`
const AURORA = /* glsl */ `
  #include <lights_fragment_end>
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAuroraTint * 0.085;
`

export function coverMaterial(reach: { value: THREE.Vector2 }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.35 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: worldUniforms.uTime, uStorm: worldUniforms.uStorm, uWind: worldUniforms.uWind, uAuroraTint: worldUniforms.uAuroraTint, uReach: reach })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_PARS}`).replace('#include <begin_vertex>', GROW).replace('#include <project_vertex>', SWAY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uAuroraTint;')
      .replace('#include <normal_fragment_maps>', FACING)
      .replace('#include <lights_fragment_end>', AURORA)
  }
  material.customProgramCacheKey = () => 'ground-cover'
  return material
}

/** Where the ring is dealt for before anybody has taken a step: by the cabin door */
const START = [-1.35, 6.5]

/** Everything the ground cover is: two meshes and the ring that fills them */
export function groundCover(): { meshes: THREE.InstancedMesh[]; ring: Ring } {
  const reach = { value: new THREE.Vector2(20, 30) }
  const material = coverMaterial(reach)
  const spots = coverSpots()
  const kinds = [
    { patches: patchesOf(spots, 'tuft', 7), shape: tuftGeometry(), most: (cover: Cover) => cover.tufts },
    { patches: patchesOf(spots, 'stalks', 8), shape: stalksGeometry(), most: (cover: Cover) => cover.stalks },
  ]
  const dealt = kinds.map(({ patches, shape, most }): Dealt => {
    const mesh = new THREE.InstancedMesh(shape, material, Math.max(1, Math.min(patches.count, most(COVER.high))))
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.receiveShadow = true
    mesh.raycast = () => null
    return { patches, mesh, most }
  })
  const ring = new Ring(dealt, reach)
  ring.deal(START[0], START[1], COVER.high)
  return { meshes: dealt.map((d) => d.mesh), ring }
}
