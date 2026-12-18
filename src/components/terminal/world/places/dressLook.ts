import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'
import { meshesOf, plainGeometry } from '../creatures/models'
import { SCAN_ALONG, SCAN_PARS, type Scans } from '../scans'
import { LOOK, made, mergeDressed, sawn } from './farmSurface'

/**
 * How the cabin and the campfire are dressed: the farm's way (farmSurface.ts writes `aLook` on every corner), with
 * bark, sawn log ends and photographed props (public/models/world/camp.glb, scripts/bake-camp.mjs) added, and
 * winter laid over all of it: stain worn to grey wood, rime blown onto walls, snow settled on what faces up.
 */

/** Sawn timber, the grain along each piece; whatever was turned on a lathe keeps its own axis */
export const timber = <T extends Part | Part[]>(parts: T): T => {
  ;[parts].flat().forEach((p) => p.shape.type !== 'CylinderGeometry' && sawn(p.shape))
  return made('wood', parts)
}

/** Painted boards: the paint has let go where the wood is cracked */
export const painted = <T extends Part | Part[]>(parts: T): T => {
  ;[parts].flat().forEach((p) => sawn(p.shape))
  return made('paint', parts)
}

/** Iron, steel, glass, enamel and ice: no grain, and a shine */
export const sleek = <T extends Part | Part[]>(parts: T): T => made('smooth', parts)

/** Stone and snow, told apart by how light they are */
export const stony = <T extends Part | Part[]>(parts: T): T => made('plain', parts)

const SPOT = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }

/** Where a photographed thing stands: its foot, its turn (leant about x first, then swung about the upright), its size against the scan's */
export type Standing = { at: [number, number, number]; turn?: [number, number, number]; scale?: number }

/** One photographed thing out of camp.glb, stood where it belongs, saying where on its picture each corner lies */
export function scannedProp(model: THREE.Object3D, name: string, { at, turn = [0, 0, 0], scale = 1 }: Standing): THREE.BufferGeometry {
  const mesh = meshesOf(model).find((m) => m.name === name) as THREE.Mesh
  const g = plainGeometry(mesh).toNonIndexed()
  const { m, q, e, p, s } = SPOT
  g.applyMatrix4(m.compose(p.set(...at), q.setFromEuler(e.set(...turn, 'YXZ')), s.setScalar(scale)))
  const { uv, position } = g.attributes
  const look = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i++) look.set([uv.getX(i), uv.getY(i), LOOK.scan], i * 3)
  Object.keys(g.attributes).forEach((key) => !['position', 'normal'].includes(key) && g.deleteAttribute(key))
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3))
  return g
}

/** Parts made in code and photographed things as one geometry, one draw call */
export function dressedWith(parts: Part[], scanned: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return scanned.length ? mergeGeometries([mergeDressed(parts), ...scanned]) : mergeDressed(parts)
}

/** The props' two pictures, as camp.glb carries them */
export function propPictures(model: THREE.Object3D): { color: THREE.Texture; lean: THREE.Texture } {
  const material = (meshesOf(model).find((m) => m.name === 'pit') as THREE.Mesh).material as THREE.MeshStandardMaterial
  return { color: material.map as THREE.Texture, lean: material.normalMap as THREE.Texture }
}

const PARS = /* glsl */ `
  uniform sampler2D uScanSnow, uScanRock, uScanWood, uScanBark, uProps, uPropsLean;
  uniform vec3 uPropTint;
  uniform vec4 uThaw;
  uniform vec3 uWinter;
  uniform float uLift;
  varying vec3 vLook;
  ${SCAN_PARS}
  ${SCAN_ALONG}
  float dressHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float dressPatch(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(dressHash(i), dressHash(i + vec2(1.0, 0.0)), f.x), mix(dressHash(i + vec2(0.0, 1.0)), dressHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float dressCloud(vec2 p) {
    const mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
    float sum = dressPatch(p) * 0.5;
    p = turn * p * 2.1 + 7.3;
    sum += dressPatch(p) * 0.3;
    p = turn * p * 2.3 + 3.1;
    return sum + dressPatch(p) * 0.2;
  }
`

/** Snow and stone, looked up from three sides as scans.ts does */
const PLAIN = /* glsl */ `
  vec3 dx = dFdx(at), dy = dFdy(at);
  vec3 side = scanSides(out_);
  if (white > 0.02) seen += scanFrom(uScanSnow, at / 1.5, side, dx / 1.5, dy / 1.5) * white * vec4(vec3(0.7), 0.12);
  if (white < 0.98) seen += scanFrom(uScanRock, at / 0.9, side, dx / 0.9, dy / 0.9) * (1.0 - white) * vec4(vec3(1.5), 1.1);
  smoothness = 0.18 * (1.0 - white);
`

/**
 * Timber with its grain. Dark stain wears off to grey wood where the grain stands proud, most near the ground;
 * paint lets go in flakes the same way and shows the wood under it.
 */
const WOOD = /* glsl */ `
  seen = scanAlong(uScanWood, vLook.xy, at, out_) * vec4(vec3(1.6), 1.5);
  float patches = texture2D(uScanWood, vLook.xy * 0.21 + 0.37).b - 0.5;
  float low = 1.0 - clamp((at.y - uWinter.x) / 2.2, 0.0, 1.0);
  float stained = 1.0 - smoothstep(0.02, 0.09, dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)));
  if (kind > ${LOOK.wood}.5) {
    float bare = smoothstep(-0.1, -0.28, seen.w * 0.5 + patches * 1.5 + mix(0.2, -0.1, low));
    vec3 under = vec3(0.2, 0.18, 0.155) * (1.0 + seen.w * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + seen.w * 0.3) * mix(1.0, 0.72, low), under, bare);
    seen *= vec4(vec3(mix(0.55, 1.0, bare)), 0.0);
  } else {
    float worn = smoothstep(0.0, 0.5, seen.w * 0.55 + patches * 1.7 + low * 0.5 - 0.12) * stained;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.195, 0.185) * (1.0 + seen.w * 0.5), worn * 0.8);
  }
  smoothness = 0.12;
`

/** A log's skin: deep furrows, dark in their beds */
const BARK = /* glsl */ `
  seen = scanAlong(uScanBark, vLook.xy * 1.1, at, out_) * vec4(vec3(3.0), 2.2);
  // Lichen and frost-grey on the ridges, the furrows left dark
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.29, 0.27), smoothstep(0.1, 0.8, seen.w) * 0.55);
`

/** Where a log was sawn through: a ring a year, cracks running out from the heart, the saw's own roughness */
const END = /* glsl */ `
  seen = scanAlong(uScanWood, vLook.xy * vec2(2.0, 0.7), at, out_) * vec4(vec3(0.7), 0.5);
  float ring = sin(vLook.x * 380.0 + 2.5 * sin(vLook.y * 7.0) + seen.w * 2.0);
  float crack = smoothstep(0.72, 0.9, dressPatch(vec2(vLook.y * 24.0, floor(vLook.x * 3.0)))) * smoothstep(0.2, 0.7, dressPatch(vLook.xy * vec2(40.0, 3.0)));
  diffuseColor.rgb *= (1.0 + 0.32 * ring) * (1.0 - 0.65 * crack);
`

/** A photographed thing: its own colours brought into this night, its own relief */
const SCAN = /* glsl */ `
  diffuseColor.rgb = texture2D(uProps, vLook.xy).rgb * uPropTint;
  seen = vec4(scanAlong(uPropsLean, vLook.xy, at, out_).xyz * 1.4, 0.0);
`

/** Rime on what stands up, driven on by the wind from the fjord; snow on what faces up. Near a fire both have thawed. */
const WINTER = /* glsl */ `
  float thawed = uThaw.w > 0.0 ? smoothstep(uThaw.w * 0.45, uThaw.w, distance(at, uThaw.xyz)) : 1.0;
  // Soot on whatever stands in the smoke, blackest on the faces turned to the flames
  float sooty = uThaw.w > 0.0 ? (1.0 - smoothstep(0.5, 1.15, distance(at.xz, uThaw.xz))) * smoothstep(1.6, 0.2, at.y - uThaw.y) : 0.0;
  diffuseColor.rgb *= mix(1.0, 0.22 + 0.3 * dressCloud(at.xz * 9.0 + at.y * 7.0), sooty);
  float flake = dressCloud(at.xz * 5.0 + at.y * 3.0);
  float settled = smoothstep(0.62, 0.9, out_.y + (flake - 0.5) * 0.7) * uWinter.y * (1.0 - white);
  float gust = dressCloud(vec2(at.x + at.z, at.y * 0.6) * 1.7 + 3.0) * 0.7 + flake * 0.3;
  float nearGround = 1.0 - clamp((at.y - uWinter.x) / 2.6, 0.0, 1.0);
  float rime = smoothstep(0.5, 0.72, gust + nearGround * nearGround * 0.3) * (1.0 - abs(out_.y)) * uWinter.z * (1.0 - white);
  float frozen = clamp(settled + rime * (0.45 + 0.5 * max(seen.w, 0.0)), 0.0, 1.0) * thawed * (kind > 3.5 && kind < 4.5 ? 0.45 : 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.86, 0.93), frozen);
  seen *= 1.0 - 0.7 * frozen;
`

/** Laid on as soon as the surface knows which way it faces, so that every light after it falls on the dressed colour */
const FRAGMENT = /* glsl */ `#include <normal_fragment_maps>
  {
    vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    float kind = floor(vLook.z + 0.5);
    vec4 seen = vec4(0.0);
    float smoothness = 0.0;
    float white = kind < 0.5 ? smoothstep(0.34, 0.6, min(vColor.r, min(vColor.g, vColor.b))) : 0.0;
    if (kind < ${LOOK.plain}.5) { ${PLAIN} }
    else if (kind < ${LOOK.paint}.5) { ${WOOD} }
    else if (kind < ${LOOK.smooth}.5) smoothness = mix(0.3, 0.62, smoothstep(0.01, 0.2, dot(diffuseColor.rgb, vec3(0.33))));
    else if (kind < ${LOOK.bark}.5) { ${BARK} }
    else if (kind < ${LOOK.end}.5) { ${END} }
    else { ${SCAN} }
    ${WINTER}
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.05);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * close), 0.0)).xyz);
    diffuseColor.rgb *= max(0.15, 1.0 + seen.w * mix(0.6, 1.0, close));
    // Ice, glass and enamel shine; iron black with soot shines less
    roughnessFactor = clamp(roughnessFactor - (seen.w + (kind > 3.5 && kind < 4.5 ? 1.0 : 0.0)) * smoothness * (1.0 - frozen), 0.22, 1.0);
  }
`

/** The moon only lights what faces it; this gives everything a little of the sky's blue back, in its own colour */
const SKY = /* glsl */ `#include <emissivemap_fragment>
  float skyFacing = max(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0);
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.45, 0.58, 0.8) * uLift * (1.0 + 1.5 * skyFacing);
`

export type Dressing = {
  scans: Scans
  props: { color: THREE.Texture; lean: THREE.Texture }
  /** What the props' daylight colours are multiplied by to bring them into this night */
  tint: [number, number, number]
  /** Height of the ground the thing stands on */
  foot: number
  /** How much snow has settled on what faces up, and how much rime the wind has stuck to what stands: 0 to 1 each */
  snow: number
  rime: number
  /** How much of the sky's own light a surface gives back, so that pale things in no lamp's reach are not lost: about 0.03 */
  lift?: number
  /** Where a fire burns and how far its warmth has thawed things, if there is one */
  thaw?: { at: THREE.Vector3; reach: number }
  key: string
}

/** Lays all of that over a material, on top of whatever else it does. It covers itself, so scans.ts leaves it alone. */
export function dress(material: THREE.MeshStandardMaterial, { scans, props, tint, foot, snow, rime, lift = 0, thaw, key }: Dressing): THREE.MeshStandardMaterial {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, {
      uScanSnow: { value: scans.snow },
      uScanRock: { value: scans.rock },
      uScanWood: { value: scans.wood },
      uScanBark: { value: scans.bark },
      uProps: { value: props.color },
      uPropsLean: { value: props.lean },
      uPropTint: { value: new THREE.Vector3(...tint) },
      uThaw: { value: new THREE.Vector4(thaw?.at.x ?? 0, thaw?.at.y ?? 0, thaw?.at.z ?? 0, thaw?.reach ?? 0) },
      uWinter: { value: new THREE.Vector3(foot, snow, rime) },
      uLift: { value: lift },
    })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aLook;\nvarying vec3 vLook;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLook = aLook;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PARS}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', FRAGMENT)
      .replace('#include <emissivemap_fragment>', SKY)
  }
  material.customProgramCacheKey = () => `dressed-${key}`
  material.userData.scanned = true
  return material
}
