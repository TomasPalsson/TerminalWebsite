import * as THREE from 'three'
import type { Breed } from './farmSheepGait'

/** Bones that carry bare face and legs rather than fleece */
const BARE = /^(Head|FrontLowerLeg|BackLowerLeg|IK|FF)/

/**
 * Marks on the shared mesh how much of each vertex is face or leg (1) and how much fleece (0), from the bones it
 * hangs on, so a sheep can have a dark face under a pale fleece.
 */
export function markBare(mesh: THREE.SkinnedMesh) {
  const geometry = mesh.geometry
  if (geometry.attributes.aBare) return
  const { skinIndex, skinWeight } = geometry.attributes
  const bare = mesh.skeleton.bones.map((b) => BARE.test(b.name))
  const marks = new Float32Array(skinIndex.count)
  for (let i = 0; i < skinIndex.count; i++) {
    let total = 0
    for (let k = 0; k < 4; k++) total += skinWeight.getComponent(i, k)
    for (let k = 0; k < 4; k++) if (bare[skinIndex.getComponent(i, k)]) marks[i] += skinWeight.getComponent(i, k) / (total || 1)
  }
  geometry.setAttribute('aBare', new THREE.BufferAttribute(marks, 1))
}

const TINT = /* glsl */ `
  #include <map_fragment>
  vec3 fleeceTexel = diffuseColor.rgb;
  diffuseColor.rgb *= mix(uWool, uSkin, smoothstep(0.25, 0.75, vBare));
`

/** How much extra night lift a coat this dark gets: none for a white fleece, all of it for a black one */
export const darkLift = (wool: readonly number[]) => 1 - THREE.MathUtils.smoothstep(0.2126 * wool[0] + 0.7152 * wool[1] + 0.0722 * wool[2], 0.1, 0.6)

/**
 * Fleece catches the sky: lifted a little where it faces up, and a soft edge of light round the outline. A dark
 * fleece would stay a silhouette under that, so it also gets the locks of the wool drawn in faint sky light.
 */
const FLEECE = /* glsl */ `
  #include <emissivemap_fragment>
  float skyFacing = max(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0);
  float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * (1.0 - smoothstep(0.25, 0.75, vBare));
  totalEmissiveRadiance += (diffuseColor.rgb + 0.01) * vec3(0.4, 0.55, 0.8) * (0.07 + 0.13 * skyFacing + 0.14 * edge);
  float locks = dot(fleeceTexel, vec3(0.333));
  totalEmissiveRadiance += vec3(0.4, 0.55, 0.8) * locks * locks * uDark * (0.11 + 0.12 * skyFacing + 0.1 * edge);
`

function dress(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aBare;\nvarying float vBare;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vBare = aBare;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uWool, uSkin;\nuniform float uDark;\nvarying float vBare;')
    .replace('#include <map_fragment>', TINT)
    .replace('#include <emissivemap_fragment>', FLEECE)
}

/** One sheep's coat: the model's own maps, coloured for this sheep. All eight share one shader. */
export function coat(maps: Pick<THREE.MeshStandardMaterial, 'map' | 'normalMap'>, breed: Breed): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: maps.map, normalMap: maps.normalMap, roughness: 0.92, metalness: 0 })
  const colours = { uWool: { value: new THREE.Color(...breed.wool) }, uSkin: { value: new THREE.Color(...breed.skin) }, uDark: { value: darkLift(breed.wool) } }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, colours)
    dress(shader)
  }
  material.customProgramCacheKey = () => 'farm-sheep'
  return material
}

/** How a horn grows, in the skeleton's own measure: from the crown out, back and down round the ear, and forward again */
function hornPath(side: number): THREE.CatmullRomCurve3 {
  const points: THREE.Vector3[] = []
  for (let i = 0; i <= 10; i++) {
    const s = i / 10
    const round = -0.5 + s * 4.3
    const reach = 0.62 * (1 - 0.3 * s)
    points.push(new THREE.Vector3(side * (0.3 + 0.75 * s ** 0.8), 5.33 + reach * Math.cos(round) * 0.85, 2.72 - reach * Math.sin(round)))
  }
  return new THREE.CatmullRomCurve3(points)
}

const RINGS = 28
const SIDES = 7

/** One curled horn, thick at the head and running out to a point, ridged along its length */
function horn(side: number): { position: number[]; index: number[] } {
  const path = hornPath(side)
  const frames = path.computeFrenetFrames(RINGS, false)
  const position: number[] = []
  const index: number[] = []
  const at = new THREE.Vector3()
  for (let i = 0; i <= RINGS; i++) {
    const s = i / RINGS
    path.getPointAt(s, at)
    const thick = (0.19 * (1 - s) ** 0.8 + 0.012) * (1 + 0.07 * Math.sin(s * 60))
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2
      const [c, d] = [Math.cos(a) * thick, Math.sin(a) * thick * 0.8]
      position.push(at.x + frames.normals[i].x * c + frames.binormals[i].x * d, at.y + frames.normals[i].y * c + frames.binormals[i].y * d, at.z + frames.normals[i].z * c + frames.binormals[i].z * d)
    }
    if (i === RINGS) break
    for (let k = 0; k < SIDES; k++) {
      const [a, b, c, d] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES), (i + 1) * SIDES + k, (i + 1) * SIDES + ((k + 1) % SIDES)]
      index.push(a, b, c, b, d, c)
    }
  }
  return { position, index }
}

/** Both horns as one shape, in the skeleton's own measure, to be hung on the head bone */
export function hornsGeometry(): THREE.BufferGeometry {
  const [left, right] = [horn(1), horn(-1)]
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([...left.position, ...right.position], 3))
  geometry.setIndex([...left.index, ...right.index.map((i) => i + left.position.length / 3)])
  geometry.computeVertexNormals()
  return geometry
}

export const hornMaterial = () => new THREE.MeshStandardMaterial({ color: '#6f6252', roughness: 0.62 })
