import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { noise2, smoothstep } from '../terrain'
import { columnParts } from './fossColumns'
import { cragParts } from './fossCrag'
import { BROOK, LIP, POOL, TOP, fromBrook } from './fossLayout'
import { fallenParts, fromOutflow, hummockParts, shingleParts, sillParts } from './fossTalus'
import { mergeKinds } from './stoneSurface'

/**
 * The rock of the waterfall as one geometry, in the world's own metres: the lava under its snow, the cap rock, the
 * columns that stand and hang round the horseshoe (all of which is seen from far off and comes first), and after
 * that the small things only somebody near can tell: the ledge's column heads, the fallen stone, the sill, the
 * shingle and the hummocks. `aFine` is 1 on those, so that the material can thin them out before they are let go.
 */

/** How far the spray reaches round the plunge: inside the first of these the stone is wet and bare, out to the second rime lies on it */
const SPRAY = { wet: 2.6, rime: 7.5 } as const
const cornersOf = (parts: Part[]) => parts.reduce((n, { shape }) => n + (shape.index ? shape.index.count : shape.attributes.position.count), 0)

/** How wet a spot is from the fall's spray, 0..1: nothing above the lip, most where the water strikes */
function sprayAt(x: number, y: number, z: number): number {
  if (y > TOP - 0.2) return 0
  const off = Math.hypot(x - LIP.x, Math.max(0, Math.abs(z - (LIP.z - 1.2)) - 1.6))
  return smoothstep(SPRAY.wet + 2, SPRAY.wet - 0.6, off + (noise2(x * 1.1, z * 1.1 + y) - 0.5) * 1.5)
}

/** Half the width of the brook's water where it passes nearest a spot */
function brookHalf(z: number): number {
  const n = BROOK.findIndex(([, bz]) => bz < z)
  return BROOK[n < 0 ? BROOK.length - 1 : n][2]
}

/**
 * Snow on what faces up, none where water runs or spray keeps the stone wet; and round the plunge, beyond the wet,
 * the spray has frozen on as rime: white on every side of a thing, not only on top.
 */
export function weather(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position: p, normal: n, aCoat: coat } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const spray = sprayAt(x, y, z)
    // The bed of the brook above the fall, and of its strands on the beach
    const bed = y > TOP - 0.4 ? smoothstep(0.1, -0.1, fromBrook(x, z) - brookHalf(z)) : z < POOL.z - 1.5 && y < POOL.y + 0.6 ? smoothstep(1.2, 0.6, fromOutflow(x, z)) : 0
    const wet = Math.max(spray, bed)
    const off = Math.hypot(x - POOL.x, y - POOL.y, z - POOL.z)
    const rime = y < TOP - 0.2 ? smoothstep(SPRAY.rime, SPRAY.wet + 1, off + (noise2(x * 2.3 + 9, z * 2.3 + y * 1.7) - 0.5) * 3) * (0.35 + 0.65 * smoothstep(-0.6, 0.3, n.getY(i))) : 0
    // It lies on all but the steepest of the rock, more raggedly the steeper
    const snow = Math.max(smoothstep(0.42, 0.7, n.getY(i) + (noise2(x * 0.8 + 3, z * 0.8 + y) - 0.5) * 0.35), rime * 0.75)
    coat.setXYZ(i, coat.getX(i), snow * (1 - wet), wet)
  }
  return g
}

/**
 * The whole of the rock. `shapes` are the scanned rocks (woodStones' `unitShapes`). `userData.far` is how many of
 * its corners are what is seen from far off: drawn that far, the small things are left out.
 */
export function fossGeometry(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const { wall, stumps } = columnParts()
  const far = [...cragParts(), ...wall]
  const near = [...stumps, ...fallenParts(shapes), ...sillParts(shapes), ...shingleParts(), ...hummockParts()]
  const g = weather(mergeKinds([...far, ...near]))
  const count = cornersOf(far)
  const fine = new Float32Array(g.attributes.position.count)
  fine.fill(1, count)
  g.setAttribute('aFine', new THREE.BufferAttribute(fine, 1))
  g.userData.far = count
  g.computeBoundingSphere()
  return g
}

/**
 * Where the small things thin out, pixel by pixel, on the way to being let go: `x` metres from the eye whole, `y`
 * gone. Foss.tsx keeps it at what the device affords.
 */
export const FOSS_FADE = { value: new THREE.Vector2(54, 64) }

/** Lays that thinning on the stone's material: the same screen-door as the cairns' and the wood's */
export function thinning<T extends THREE.MeshStandardMaterial>(material: T): T {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uFossFade = FOSS_FADE
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float aFine;\nvarying float vFine;\nvoid main() {\n  vFine = aFine;')
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      `uniform vec2 uFossFade;\nvarying float vFine;\nvoid main() {
        if (vFine > 0.5) {
          float keptF = 1.0 - smoothstep(uFossFade.x, uFossFade.y, length(vViewPosition));
          if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= keptF) discard;
        }`
    )
  }
  const stone = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${stone}-thinning`
  return material
}
