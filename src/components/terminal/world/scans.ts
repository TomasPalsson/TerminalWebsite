import { useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { versioned } from '../../../utils/assetVersions'
import { keep } from './strike'

/**
 * Photographed surfaces laid over everything that stands outside. Each picture (scripts/bake-scans.mjs) holds the
 * lean of the surface in red and green and its light and dark in blue; the colour stays the maker's own.
 */
type Scan = 'snow' | 'rock' | 'wood' | 'bark' | 'hay' | 'turf' | 'shore'
export type Scans = Record<Scan, THREE.Texture>

/** Hay and turf are the farm's, which lays its scans on by itself (places/farmMaterial.ts); the shore is the beach's shingle (landShader.ts) */
const NAMES: Scan[] = ['snow', 'rock', 'wood', 'bark', 'hay', 'turf', 'shore']
/** One list, used by the download and by whoever asks for the pictures: the cache is kept by it */
const URLS = NAMES.map((name) => versioned(`/textures/scan-${name}.webp`))

function prepare(loaded: THREE.Texture | THREE.Texture[]) {
  ;[loaded].flat().forEach((texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 8
    // Numbers, not colours
    texture.colorSpace = THREE.NoColorSpace
    texture.needsUpdate = true
  })
  keep([loaded].flat())
}

/** The same objects for as long as the pictures stay loaded, so that nothing done with them is done twice */
export function useScans(): Scans {
  const [snow, rock, wood, bark, hay, turf, shore] = useTexture(URLS, prepare)
  return useMemo(() => ({ snow, rock, wood, bark, hay, turf, shore }), [snow, rock, wood, bark, hay, turf, shore])
}

/** Starts the download before anybody walks out of the door */
export const preloadScans = () => useTexture.preload(URLS)

/** Looks a scan up from three sides at once, so it needs no unwrapping and shows no seams */
export const SCAN_PARS = /* glsl */ `
  /** xyz: which way the surface leans there; w: how light it is, around 0 */
  vec4 scanFrom(sampler2D map, vec3 p, vec3 side, vec3 dx, vec3 dy) {
    vec3 x = textureGrad(map, p.zy, dx.zy, dy.zy).rgb - 0.5;
    vec3 y = textureGrad(map, p.xz, dx.xz, dy.xz).rgb - 0.5;
    vec3 z = textureGrad(map, p.xy, dx.xy, dy.xy).rgb - 0.5;
    return vec4(vec3(0.0, x.y, x.x) * side.x + vec3(y.x, 0.0, y.y) * side.y + vec3(z.x, z.y, 0.0) * side.z, x.b * side.x + y.b * side.y + z.b * side.z) * 2.0;
  }
  vec3 scanSides(vec3 n) {
    vec3 w = pow(abs(n), vec3(5.0));
    return w / (w.x + w.y + w.z);
  }
`

/** A scan laid on by a surface's own corners (see places/farmSurface.ts): xyz which way it leans there, in the world; w how light it is */
export const SCAN_ALONG = /* glsl */ `
  vec4 scanAlong(sampler2D map, vec2 uv, vec3 at, vec3 n) {
    vec3 seen = texture2D(map, uv).rgb - 0.5;
    vec3 q0 = dFdx(at), q1 = dFdy(at);
    vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 across = cross(q1, n), along = cross(n, q0);
    vec3 t = across * s0.x + along * s1.x, b = across * s0.y + along * s1.y;
    float size = max(dot(t, t), dot(b, b));
    float fit = size == 0.0 ? 0.0 : inversesqrt(size);
    return vec4((t * seen.x + b * seen.y) * fit, seen.z) * 2.0;
  }
`

/** Metres one copy of each picture covers */
const COVER = { snow: 1.5, rock: 1.9, wood: 1.1 } as const

const fragment = (neutral: 'rock' | 'wood') => /* glsl */ `
  #ifdef USE_COLOR
  {
    vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 dx = dFdx(at), dy = dFdy(at);
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    vec3 side = scanSides(out_);
    // What a thing is made of shows in its colour: white is snow, brown is wood, grey and black are ${neutral}
    float white = smoothstep(0.34, 0.6, min(vColor.r, min(vColor.g, vColor.b)));
    float brown = (1.0 - white) * smoothstep(1.2, 1.7, vColor.r / max(vColor.b, 0.002));
    float plain = 1.0 - white - brown;
    ${neutral === 'wood' ? 'brown += plain; plain = 0.0;' : ''}
    vec4 seen = vec4(0.0);
    if (white > 0.02) seen += scanFrom(uScanSnow, at / ${COVER.snow.toFixed(2)}, side, dx / ${COVER.snow.toFixed(2)}, dy / ${COVER.snow.toFixed(2)}) * white * vec4(vec3(0.7), 0.12);
    if (plain > 0.02) seen += scanFrom(uScanRock, at / ${COVER.rock.toFixed(2)}, side, dx / ${COVER.rock.toFixed(2)}, dy / ${COVER.rock.toFixed(2)}) * plain * vec4(vec3(1.1), 0.75);
    if (brown > 0.02) seen += scanFrom(uScanWood, at / ${COVER.wood.toFixed(2)}, side, dx / ${COVER.wood.toFixed(2)}, dy / ${COVER.wood.toFixed(2)}) * brown * vec4(vec3(0.9), 0.85);
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.05);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * close), 0.0)).xyz);
    diffuseColor.rgb *= 1.0 + seen.w * mix(0.6, 1.0, close);
    roughnessFactor = clamp(roughnessFactor - seen.w * 0.18 * (1.0 - white), 0.25, 1.0);
  }
  #endif
  #include <lights_physical_fragment>
`

/** Lays the scans over a material, on top of whatever else it does */
function cover(material: THREE.MeshStandardMaterial, scans: Scans, neutral: 'rock' | 'wood') {
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { uScanSnow: { value: scans.snow }, uScanRock: { value: scans.rock }, uScanWood: { value: scans.wood } })
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D uScanSnow, uScanRock, uScanWood;\n${SCAN_PARS}\nvoid main() {`)
      .replace('#include <lights_physical_fragment>', fragment(neutral))
  }
  // Or three.js would take every covered material for the same one
  material.customProgramCacheKey = () => `scan-${neutral}-${key}`
  material.userData.scanned = true
}

const BARK = /* glsl */ `
  #ifdef USE_COLOR
  if (vCard < 0.5) {
    vec3 at = vObj / 0.55;
    vec3 dx = dFdx(at), dy = dFdy(at);
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    vec4 seen = scanFrom(uScanBark, at, scanSides(out_), dx, dy);
    float bare = 1.0 - smoothstep(0.35, 0.7, vColor.r);
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.08);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * bare * close), 0.0)).xyz);
    diffuseColor.rgb *= 1.0 + seen.w * 0.9 * bare;
  }
  #endif
  #include <lights_physical_fragment>
`

/** Trees sway, so their bark is looked up in the tree's own space (see woodShader) */
function coverTrees(wood: THREE.Object3D | undefined, scans: Scans) {
  wood?.traverse((object) => {
    const { material } = object as THREE.Mesh
    if (!(material instanceof THREE.MeshStandardMaterial) || material.userData.scanned || !material.customProgramCacheKey().startsWith('wood-')) return
    const before = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer)
      shader.uniforms.uScanBark = { value: scans.bark }
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform sampler2D uScanBark;\n${SCAN_PARS}\nvoid main() {`).replace('#include <lights_physical_fragment>', BARK)
    }
    material.customProgramCacheKey = () => `bark-${key}`
    material.userData.scanned = true
  })
}

/** Places built of still things in plain vertex colours, and what their greys are made of */
const COVERED: Record<string, 'rock' | 'wood'> = {
  cabin: 'wood', cairns: 'rock', campfire: 'rock', farm: 'wood', hotSpring: 'rock', iceCave: 'rock', lighthouse: 'rock', pier: 'wood', seals: 'rock', starHill: 'rock', signpost: 'wood',
}
const PLAIN = new Set(['position', 'normal', 'color', 'uv'])

/** Covers everything under a group named after its place. Things that move are left out: the pattern would slide over them. */
export function coverPlaces(stage: THREE.Object3D, scans: Scans) {
  coverTrees(stage.getObjectByName('wood'), scans)
  Object.entries(COVERED).forEach(([id, neutral]) => {
    stage.getObjectByName(id)?.traverse((object) => {
      const { material, geometry } = object as THREE.Mesh
      if (!(material instanceof THREE.MeshStandardMaterial) || !material.vertexColors || material.userData.scanned) return
      const rigged = Object.keys(geometry.attributes).some((name) => !PLAIN.has(name))
      let moving = false
      object.traverseAncestors((parent) => {
        moving ||= parent.userData.moving === true
      })
      if (material.transparent || material.metalness > 0.3 || rigged || moving) return
      cover(material, scans, neutral)
    })
  })
}
