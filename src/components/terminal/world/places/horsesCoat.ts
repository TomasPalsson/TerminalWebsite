import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

/** A square of the model's atlas: column and row */
type Tile = [number, number]

/** The atlas holds eight coats, four across and two down, and eight manes laid out the same way */
const ACROSS = 4
const DOWN = 2
/** The squares the baked horse is painted from: the grey coat and the flaxen hair */
const PAINTED: { coat: Tile; hair: Tile } = { coat: [0, 0], hair: [2, 0] }

/** One horse's colours, and how much of the night's snow lies on its back */
export type Coat = { name: string; coat: Tile; hair: Tile; snow: number }

/** Dun with a dark mane, legs and a stripe down the back; black; chestnut pinto with a flaxen mane */
export const COATS: Coat[] = [
  { name: 'Dun horse', coat: [3, 1], hair: [1, 1], snow: 0.45 },
  { name: 'Black horse', coat: [1, 1], hair: [1, 1], snow: 0.8 },
  { name: 'Pinto', coat: [1, 0], hair: [2, 0], snow: 0.5 },
]

/** How far to slide the texture so that what was painted from one square is painted from another */
export function tileOffset(to: Tile, from: Tile): [number, number] {
  return [(to[0] - from[0]) / ACROSS, (to[1] - from[1]) / DOWN]
}

/** A thick winter coat at night: snow on the back, the sky caught in the long hair at the edges, never quite black */
const WINTER = /* glsl */ `
  #include <emissivemap_fragment>
  vec3 toEye = normalize(vViewPosition);
  float facing = clamp(dot(normal, toEye), 0.0, 1.0);
  vec3 up = inverseTransformDirection(normal, viewMatrix);
  float fleck = fract(sin(dot(floor(vMapUv * 1400.0), vec2(12.9898, 78.233))) * 43758.5453);
  float dust = smoothstep(0.5, 0.95, up.y) * uSnow * (0.25 + 0.75 * fleck * fleck);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.94), dust);
  float rim = pow(1.0 - facing, 2.5) * (0.35 + 0.65 * smoothstep(-0.4, 0.6, up.y));
  totalEmissiveRadiance += (diffuseColor.rgb * 0.7 + 0.05) * (vec3(0.2, 0.28, 0.4) + uAuroraTint * 0.55) * rim;
  totalEmissiveRadiance += (diffuseColor.rgb * 0.9 + 0.05) * (vec3(0.13, 0.16, 0.2) + uAuroraTint * 0.1) * (0.5 + 0.5 * up.y);
`

/** One part of one horse: the model's own material with the atlas slid to this horse's square, and winter on it */
function winterCoat(from: THREE.MeshStandardMaterial, tile: Tile, painted: Tile, snow: number): THREE.MeshStandardMaterial {
  const material = from.clone()
  if (from.map) {
    material.map = from.map.clone()
    material.map.offset.set(...tileOffset(tile, painted))
    material.map.wrapS = material.map.wrapT = THREE.RepeatWrapping
  }
  material.roughness = 0.92
  material.metalness = 0
  const uSnow = { value: snow }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSnow, uAuroraTint: worldUniforms.uAuroraTint })
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSnow;\nuniform vec3 uAuroraTint;')
      .replace('#include <emissivemap_fragment>', WINTER)
  }
  return material
}

/** Gives a horse its colours. The two parts of the model are told apart by their material's name; returns what to dispose of. */
export function dress(root: THREE.Object3D, coat: Coat): THREE.MeshStandardMaterial[] {
  const made: THREE.MeshStandardMaterial[] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const from = mesh.material as THREE.MeshStandardMaterial
    const part = from.name === 'hair' ? 'hair' : 'coat'
    mesh.material = winterCoat(from, coat[part], PAINTED[part], coat.snow)
    mesh.castShadow = true
    mesh.receiveShadow = true
    made.push(mesh.material as THREE.MeshStandardMaterial)
  })
  return made
}

export function undress(materials: THREE.MeshStandardMaterial[]) {
  for (const material of materials) {
    material.map?.dispose()
    material.dispose()
  }
}
