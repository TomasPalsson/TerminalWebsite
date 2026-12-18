import * as THREE from 'three'

/**
 * How a puffin looks and bends. The model is a scan of a mounted bird (see scripts/creatures.mjs): the right
 * colours, and no bones. It stands on y = 0 facing +z, 0.2 m to the crown. The vertex shader gives it a neck to
 * turn and nod its head on, and hips to throw its feet forward from when it comes in to land.
 */

/** The joints it bends about, in its own metres: the root of the neck, and where the legs meet the body */
export const NECK = new THREE.Vector3(-0.004, 0.138, 0.004)
export const HIP = new THREE.Vector3(0, 0.04, 0)
/** The middle of the body, which it turns about on the wing, and how far the mount stands up from lying level */
export const MIDDLE = new THREE.Vector3(0, 0.09, 0)
export const UPRIGHT = 0.95
/** The mount holds its head a little to one side (radians about y) */
export const HEAD_YAW = -0.35
/** Radians the legs swing forward when the feet are thrown out to land, and how much wider apart they go */
export const REACH = 0.85
export const SPLAY = 0.7

const vec = (v: THREE.Vector3) => `vec3(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`

/** `aPose` is one bird's own: x head down (radians), y head turned (radians), z feet thrown forward 0..1. `w` is 1 for a point, 0 for a direction. */
const BEND = /* glsl */ `
  attribute vec3 aPose;
  vec3 lundiAboutX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
  vec3 lundiAboutY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
  vec3 lundiBend(vec3 p, vec3 from, float w) {
    float neckK = smoothstep(0.122, 0.15, from.y);
    float legK = 1.0 - smoothstep(0.026, 0.042, from.y);
    vec3 neck = ${vec(NECK)} * w;
    vec3 hip = ${vec(HIP)} * w;
    p = lundiAboutY(p - neck, aPose.y * neckK) + neck;
    p = lundiAboutX(p - neck, aPose.x * neckK) + neck;
    vec3 leg = lundiAboutX(p - hip, -aPose.z * ${REACH.toFixed(2)}) + hip;
    leg.x *= 1.0 + aPose.z * ${SPLAY.toFixed(2)} * w;
    return mix(p, leg, legK);
  }
`

/** Its own colour shows a little with no light on it at all, so that the white of its front reads by the moon */
const LIFT = /* glsl */ `
  #include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.71, 0.8) * 0.16;
`

/** Teaches a material's vertex shader the bending; the depth one that draws its shadow has no normals to turn */
function bend(shader: { vertexShader: string }, normals: boolean) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = lundiBend(transformed, position, 1.0);')
  if (normals) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = lundiBend(objectNormal, position, 0.0);')
}

/** The plumage as it was scanned, and the material that draws the same bent bird into the moon's shadow map */
export function puffinMaterials(map: THREE.Texture | null): { plumage: THREE.MeshStandardMaterial; shadow: THREE.MeshDepthMaterial } {
  const plumage = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 })
  plumage.onBeforeCompile = (shader) => {
    bend(shader, true)
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', LIFT)
  }
  plumage.customProgramCacheKey = () => 'lundi'
  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  shadow.onBeforeCompile = (shader) => bend(shader, false)
  shadow.customProgramCacheKey = () => 'lundi-shadow'
  return { plumage, shadow }
}

/** A puffin's wing is short and narrow: the ptarmigan's, made this much smaller across, through and along the body */
export const WING_SIZE = new THREE.Vector3(0.68, 0.8, 0.6)
/** As dark as its back */
export const WING_COLOUR = '#16171b'

/**
 * The scan comes without the way its surface faces, to keep the download small. This works it out: every corner
 * faces the way the triangles round that point in space do, so that the seams of its unwrapping do not show.
 */
export function rounded(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.attributes.position
  const index = g.index
  const count = index ? index.count : p.count
  const corner = (n: number) => (index ? index.getX(n) : n)
  const sums = new Map<string, THREE.Vector3>()
  const key = (i: number) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`
  const [a, b, c, face] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let n = 0; n < count; n += 3) {
    const [i, j, k] = [corner(n), corner(n + 1), corner(n + 2)]
    face.crossVectors(b.fromBufferAttribute(p, j).sub(a.fromBufferAttribute(p, i)), c.fromBufferAttribute(p, k).sub(a))
    for (const at of [i, j, k]) {
      const sum = sums.get(key(at)) ?? new THREE.Vector3()
      sums.set(key(at), sum.add(face))
    }
  }
  const normals = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) (sums.get(key(i)) ?? face.set(0, 1, 0)).clone().normalize().toArray(normals, i * 3)
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return g
}
