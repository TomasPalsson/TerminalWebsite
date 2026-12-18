import * as THREE from 'three'
import { SCAN_ALONG, SCAN_PARS, type Scans } from '../scans'
import { worldUniforms } from '../worldUniforms'
import { LOOK } from './farmSurface'
import { ROOM } from './stoneRoom'
import { KIND } from './stoneSurface'

const PARS = /* glsl */ `
  uniform sampler2D uScanSnow, uScanRock, uScanWood, uScanTurf, uRocks, uRocksLean;
  uniform vec3 uLine, uLineTint, uAuroraTint;
  uniform float uTar;
  varying vec3 vLook, vCoat, vObj, vEye;
  ${SCAN_PARS}
  ${SCAN_ALONG}
  float stoneHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float stoneNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(stoneHash(i), stoneHash(i + vec2(1.0, 0.0)), f.x), mix(stoneHash(i + vec2(0.0, 1.0)), stoneHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  /** A model's own picture of its relief, which counts its rows from the top: which way the surface leans there, in the world */
  vec3 leanAlong(sampler2D map, vec2 uv, vec3 at, vec3 n) {
    vec3 seen = texture2D(map, uv).rgb - 0.5;
    vec3 q0 = dFdx(at), q1 = dFdy(at);
    vec2 s0 = dFdx(uv), s1 = dFdy(uv);
    vec3 across = cross(q1, n), along = cross(n, q0);
    vec3 t = across * s0.x + along * s1.x, b = across * s0.y + along * s1.y;
    float size = max(dot(t, t), dot(b, b));
    float fit = size == 0.0 ? 0.0 : inversesqrt(size);
    return (t * seen.x - b * seen.y) * fit * 2.0;
  }
  ${ROOM}
`

/** Snow, stone and turf, told apart by colour and looked up from three sides, as the farm does */
const PLAIN = /* glsl */ `
  float white = smoothstep(0.34, 0.6, min(vColor.r, min(vColor.g, vColor.b)));
  float green = (1.0 - white) * smoothstep(1.1, 1.5, vColor.g / max(vColor.b, 0.002));
  float grey = 1.0 - white - green;
  if (white > 0.02) seen += scanFrom(uScanSnow, at / 1.5, side, dx / 1.5, dy / 1.5) * white * vec4(vec3(0.7), 0.12);
  if (grey > 0.02) seen += scanFrom(uScanRock, at / 1.3, side, dx / 1.3, dy / 1.3) * grey * vec4(vec3(1.2), 0.8);
  if (green > 0.02) seen += scanFrom(uScanTurf, at / 0.7, side, dx / 0.7, dy / 0.7) * green * vec4(vec3(1.6), 1.0);
  rough = 0.9 - 0.15 * grey * seen.w;
  glow *= 1.0 - white;
`

/** Timber with its grain; on painted boards the paint has let go where the wood is cracked, most near the gangle */
const WOOD = /* glsl */ `
  seen = scanAlong(uScanWood, vLook.xy, at, out_) * vec4(vec3(1.5), 1.5);
  if (kind > ${LOOK.wood}.5) {
    float patches = texture2D(uScanWood, vLook.xy * 0.21 + 0.37).b - 0.5;
    float height = clamp(vObj.y / 2.2, 0.0, 1.0);
    float bare = smoothstep(-0.1, -0.28, seen.w * 0.5 + patches * 1.5 + mix(0.02, 0.36, height));
    vec3 timber = vec3(0.2, 0.18, 0.155) * (1.0 + seen.w * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + seen.w * 0.3) * mix(0.72, 1.0, height), timber, bare);
    seen *= vec4(vec3(mix(0.55, 1.0, bare)), 0.0);
    glow *= 1.0 - bare;
    // Tarred boards (uTar, the church): black, but the tar shines where it has not weathered off
    tar = uTar * (1.0 - bare) * (1.0 - smoothstep(0.02, 0.05, max(vColor.r, max(vColor.g, vColor.b))));
  }
  rough = mix(0.86 - seen.w * 0.12, 0.38 + seen.w * 0.2, tar);
`

/** A photographed rock: scanned by daylight on a mossy bank, here basalt at night that keeps a little of its moss */
const ROCK = /* glsl */ `
  vec3 own = texture2D(uRocks, vLook.xy).rgb;
  float light = dot(own, vec3(0.3, 0.55, 0.15));
  diffuseColor.rgb = vColor.rgb * mix(vec3(light), own, 0.55) * 9.0;
  seen = vec4(leanAlong(uRocksLean, vLook.xy, at, out_) * 1.5, 0.0) + scanFrom(uScanRock, at / 0.7, side, dx / 0.7, dy / 0.7) * vec4(vec3(0.8), 0.45);
  rough = 0.88 - 0.15 * seen.w;
`

/**
 * Painted render on the tower, in the tower's own space: rain has run down it in streaks, the paint has let go in
 * flakes (an older white coat under the colour, bare render under that), the gallery's iron has bled rust down
 * the wall under every bracket, and green grows up the foot.
 */
const PLASTER = /* glsl */ `
  float angle = atan(vObj.x, vObj.z);
  float radius = length(vObj.xz);
  vec4 grit = scanFrom(uScanRock, at / 0.5, side, dx / 0.5, dy / 0.5);
  seen = grit * vec4(vec3(0.5), 0.22);
  float coloured = smoothstep(1.25, 1.6, vColor.r / max(vColor.b, 0.002));
  float streak = stoneNoise(vec2(angle * 9.0, vObj.y * 0.35)) * stoneNoise(vec2(angle * 23.0, vObj.y * 0.15 + 3.0));
  diffuseColor.rgb *= 1.0 - smoothstep(0.1, 0.5, streak) * mix(0.45, 0.3, coloured);
  float low = smoothstep(4.5, 0.8, vObj.y);
  float patchy = stoneNoise(vec2(angle * 3.0 + vObj.y * 0.4, vObj.y * 1.3)) * 0.6 + stoneNoise(vec2(angle * 11.0, vObj.y * 4.0)) * 0.4 + grit.w * 0.16 + low * 0.1 + (stoneNoise(vec2(angle * 70.0, vObj.y * 45.0)) - 0.5) * 0.07;
  float flaked = smoothstep(0.685, 0.72, patchy);
  float bare = smoothstep(0.74, 0.765, patchy);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.54, 0.5) * (1.0 - 0.3 * smoothstep(0.1, 0.5, streak)), flaked * coloured);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.235, 0.22) * (1.0 + grit.w * 0.9) * (0.75 + 0.5 * stoneNoise(vec2(angle * 31.0, vObj.y * 19.0))), bare);
  float bracket = abs(fract(angle * 3.8197 + 0.5) - 0.5) * 2.0;
  float under = radius < 2.02 ? smoothstep(7.4, 12.2, vObj.y) * step(vObj.y, 12.4) : step(11.8, vObj.y) * step(vObj.y, 12.7) * 0.8;
  float rust = under * (0.25 + 0.75 * smoothstep(0.6, 0.1, bracket)) * smoothstep(0.3, 0.7, stoneNoise(vec2(angle * 34.0, vObj.y * 0.3)) + under * 0.25);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.3, 0.14), rust * 0.9);
  float growth = low * step(radius, 2.6) * smoothstep(0.45, 0.8, stoneNoise(vec2(angle * 5.0, vObj.y * 1.4) + 9.0) + low * 0.2);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.6, 0.38), growth * 0.7);
  glow *= 1.0 - 0.5 * bare;
  rough = 0.93 - 0.1 * grit.w;
`

/** Towelling: the snow's own crumbs, a hand wide */
const CLOTH = /* glsl */ `
  seen = scanFrom(uScanSnow, at / 0.2, side, dx / 0.2, dy / 0.2) * vec4(vec3(1.1), 0.4);
  rough = 1.0;
`

/** Iron and painted steel: pitted, and rusting from the pits outwards */
const IRON = /* glsl */ `
  vec4 pit = scanFrom(uScanRock, at / 0.45, side, dx / 0.45, dy / 0.45);
  float rust = smoothstep(0.45, 0.75, pit.w * 0.5 + stoneNoise(at.xz * 3.0 + at.y * 2.3) * 0.6 + stoneNoise(at.xy * 13.0 + at.z * 11.0) * 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.07, 0.03) * (1.0 + pit.w), rust * 0.8);
  seen = pit * vec4(vec3(0.4), 0.2);
  rough = mix(0.36, 0.9, rust);
`

/**
 * Water on stone. What is wet is darker and shines; where the water stands (uLine: its height in the thing's own
 * space, how far up it leaves its mark, how shiny the mark is) it has left its line in uLineTint: pale silica round a
 * hot spring, dark wrack on the shore.
 */
const WATER = /* glsl */ `
  float fleck = stoneNoise(at.xz * 9.0 + at.y * 7.0);
  float wet = vCoat.z > 0.01 ? smoothstep(0.25, 0.75, vCoat.z + (fleck - 0.5) * 0.4) : 0.0;
  diffuseColor.rgb *= mix(1.0, 0.68, wet);
  rough = mix(rough, 0.3, wet);
  float above = vObj.y - uLine.x + (stoneNoise(at.xz * 4.0) - 0.5) * uLine.y * 0.5;
  float line = wet * smoothstep(-0.06, 0.0, above) * smoothstep(uLine.y, uLine.y * 0.2, above + (fleck - 0.5) * uLine.y * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLineTint * (0.75 + 0.5 * stoneNoise(at.xz * 31.0 + at.y * 23.0)), line * 0.9);
  rough = mix(rough, uLine.z, line);
`

/** Snow where the place says it lies (aCoat.y): it ends raggedly, and goes first from what stands proud of the surface */
const SNOW = /* glsl */ `
  float drift = stoneNoise(at.xz * 3.1 + at.y * 1.7) * 0.6 + stoneNoise(at.xz * 12.0 + at.y * 9.0) * 0.4;
  snow = vCoat.y > 0.01 ? smoothstep(0.42, 0.6, vCoat.y + (drift - 0.5) * 0.45 - seen.w * 0.3) : 0.0;
  if (snow > 0.0) {
    vec4 crumbs = scanFrom(uScanSnow, at / 1.5, side, dx / 1.5, dy / 1.5) * vec4(vec3(0.7), 0.12);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.81, 0.91), snow);
    seen = mix(seen, crumbs, snow);
    rough = mix(rough, 0.82, snow);
    glow *= 1.0 - snow;
  }
`

/** Every surface in turn, then water and snow over it. The moon only lights what faces it, so what faces up is lifted a little in the sky's blue, as on the farm. */
const FRAGMENT = /* glsl */ `#include <emissivemap_fragment>
  {
    vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    vec3 dx = dFdx(at), dy = dFdy(at);
    vec3 side = scanSides(out_);
    float kind = floor(vLook.z + 0.5);
    vec4 seen = vec4(0.0);
    float rough = 0.25;
    float glow = vCoat.x;
    vec3 shining = vec3(0.0);
    float snow = 0.0;
    float tar = 0.0;
    if (kind < ${LOOK.plain}.5) { ${PLAIN} }
    else if (kind < ${LOOK.paint}.5) { ${WOOD} }
    else if (kind < ${KIND.rock - 1}.5) rough = 0.25;
    else if (kind < ${KIND.rock}.5) { ${ROCK} }
    else if (kind < ${KIND.plaster}.5) { ${PLASTER} }
    else if (kind < ${KIND.room}.5) { shining = stoneRoom(vLook.xy, normalize(vEye)); diffuseColor.rgb = vec3(0.01); glow = 0.0; }
    else if (kind < ${KIND.cloth}.5) { ${CLOTH} }
    else { ${IRON} }
    ${WATER}
    ${SNOW}
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.05);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * close), 0.0)).xyz);
    diffuseColor.rgb *= max(0.15, 1.0 + seen.w * mix(0.6, 1.0, close));
    roughnessFactor = clamp(rough, 0.1, 1.0);
    if (tar > 0.0) {
      // What a tarred board shows at night is the sky in it: most where it is looked along, and by its grain
      vec3 leanT = normalize(out_ + seen.xyz * 1.6), eyeT = normalize(cameraPosition - at);
      float alongT = 0.07 + 0.45 * pow(1.0 - max(dot(leanT, eyeT), 0.0), 3.0);
      float skyT = smoothstep(-0.35, 0.5, reflect(-eyeT, leanT).y);
      shining += tar * (1.0 - snow) * alongT * skyT * (vec3(0.3, 0.42, 0.62) * 0.4 + uAuroraTint * 0.32) * (1.0 + seen.w * 1.5);
    }
    float skyFacing = max(out_.y, 0.0);
    // Snow takes the light of the curtains overhead exactly as the land's snow does, so that the two do not part
    vec3 sky = mix(vec3(0.4, 0.55, 0.8) * (0.012 + 0.07 * skyFacing), uAuroraTint * (0.35 + 0.65 * out_.y) * 0.085, snow);
    totalEmissiveRadiance += shining + diffuseColor.rgb * (glow * 0.22 + sky);
  }
`

export type StoneLook = {
  scans: Scans
  /** The scanned rocks' own pictures (stoneSurface's `rockPictures`) */
  rocks: { color: THREE.Texture; lean: THREE.Texture }
  /** Where the water stands in the thing's own space, how far up it leaves its mark, in what colour, and how rough the mark is */
  line: { y: number; reach: number; tint: [number, number, number]; rough: number }
  /** 1 where boards painted black are tarred and shine (the church); left out, paint is paint */
  tar?: number
  key: string
}

/**
 * What all that never moves at the lighthouse and the hot spring is drawn with: each part's surface laid on it by
 * `aLook` (farmSurface.ts, stoneSurface.ts), then water, then snow, by `aCoat`. It covers itself, so scans.ts is
 * told to leave it alone.
 */
export function stoneLook({ scans, rocks, line, key, tar = 0 }: StoneLook): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uScanSnow: { value: scans.snow },
      uScanRock: { value: scans.rock },
      uScanWood: { value: scans.wood },
      uScanTurf: { value: scans.turf },
      uRocks: { value: rocks.color },
      uRocksLean: { value: rocks.lean },
      uLine: { value: new THREE.Vector3(line.y, line.reach, line.rough) },
      uLineTint: { value: new THREE.Vector3(...line.tint) },
      uAuroraTint: worldUniforms.uAuroraTint,
      uTar: { value: tar },
    })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aLook, aCoat;\nvarying vec3 vLook, vCoat, vObj, vEye;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLook = aLook;\n  vCoat = aCoat;\n  vObj = position;\n  vEye = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${PARS}\nvoid main() {`).replace('#include <emissivemap_fragment>', FRAGMENT)
  }
  material.customProgramCacheKey = () => `stone-look-${key}`
  material.userData.scanned = true
  return material
}
