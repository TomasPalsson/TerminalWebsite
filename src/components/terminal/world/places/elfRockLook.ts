import * as THREE from 'three'
import { SCAN_PARS, type Scans } from '../scans'
import { worldUniforms } from '../worldUniforms'
import { NOISE } from './elfRockShaders'

const PARS = /* glsl */ `
  uniform sampler2D uScanSnow, uScanRock, uScanTurf, uRocks;
  uniform vec3 uAuroraTint;
  uniform float uTime;
  varying vec3 vLook, vObj;
  ${SCAN_PARS}
  ${NOISE}
`

/** Lava: nearly black where it broke, rusty where the gas left it full of holes; the scanned stones bring their own picture, greyed to match */
const STONE = /* glsl */ `
  float scanned = step(0.5, vLook.z);
  vec4 crag = scanFrom(uScanRock, at / 2.1, side, dx / 2.1, dy / 2.1);
  vec4 grit = scanFrom(uScanRock, at / 0.5 + 0.37, side, dx / 0.5, dy / 0.5);
  vec4 seen = crag * vec4(vec3(1.6), 0.7) * (1.0 - 0.6 * scanned) + grit * vec4(vec3(1.0), 0.5);
  float big = fbm(vObj * 1.6);
  float mid = fbm(vObj * 6.5 + 3.0);
  vec3 stone = mix(vec3(0.065, 0.065, 0.078), vec3(0.2, 0.19, 0.195), clamp(0.45 + seen.w * 0.9 + (mid - 0.5) * 0.7, 0.0, 1.0));
  stone = mix(stone, vec3(0.16, 0.085, 0.055) * (0.7 + 0.6 * mid), smoothstep(0.5, 0.7, big) * 0.6);
  vec3 own = texture2D(uRocks, vLook.xy).rgb;
  stone = mix(stone, mix(vec3(dot(own, vec3(0.3, 0.55, 0.15))), own, 0.3) * vec3(1.35, 1.4, 1.65) * (1.0 + seen.w * 0.5), scanned);
`

/** What grows on it: crusts of lichen on the bare faces, pale and a few orange, and cushions of moss wherever a ledge holds water */
const GROWTH = /* glsl */ `
  float crust = smoothstep(0.64, 0.72, vn2(vObj * 11.0 + 2.0) + grit.w * 0.14) * smoothstep(0.9, 0.3, out_.y);
  float orange = step(0.6, vn(vObj * 3.0 + 40.0));
  stone = mix(stone, mix(vec3(0.27, 0.3, 0.24), vec3(0.4, 0.22, 0.04), orange) * (0.8 + 0.4 * mid), crust * 0.75);
  vec4 tuft = scanFrom(uScanTurf, at / 0.4, side, dx / 0.4, dy / 0.4);
  float mossy = smoothstep(0.46, 0.6, fbm(vObj * 2.4 + 5.0) * 0.7 + out_.y * 0.3 + crag.w * 0.25 - vObj.y * 0.03) * smoothstep(-0.4, 0.2, out_.y);
  stone = mix(stone, mix(vec3(0.03, 0.065, 0.025), vec3(0.17, 0.22, 0.085), clamp(0.45 + tuft.w * 1.3 + (mid - 0.5) * 0.5, 0.0, 1.0)), mossy);
  seen = mix(seen, tuft * vec4(vec3(1.3), 0.0), mossy);
`

/** Snow lies only where it can: on what is nearly level, and banked against the foot. Its edge is ragged and it buries the moss last. */
const SNOW = /* glsl */ `
  float drift = fbm(vObj * 4.5 + 11.0);
  float lying = smoothstep(0.6, 0.76, out_.y + (drift - 0.5) * 0.3 - mossy * 0.05 + crag.w * 0.08);
  float banked = smoothstep(0.22, 0.03, vObj.y + (drift - 0.5) * 0.22) * smoothstep(-0.3, 0.5, out_.y);
  float snow = max(lying, banked);
  vec4 crumbs = scanFrom(uScanSnow, at / 1.5, side, dx / 1.5, dy / 1.5) * vec4(vec3(0.7), 0.12);
  stone = mix(stone, vec3(0.8, 0.86, 0.94), snow);
  seen = mix(seen, crumbs, snow);
`

/** The moon lights only what faces it, so what faces up is lifted in the sky's blue; snow takes the aurora as the land's does (see stoneLook.ts) */
const FRAGMENT = /* glsl */ `#include <emissivemap_fragment>
  {
    vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    vec3 dx = dFdx(at), dy = dFdy(at);
    vec3 side = scanSides(out_);
    ${STONE}
    ${GROWTH}
    ${SNOW}
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.05);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * close), 0.0)).xyz);
    diffuseColor.rgb = stone * max(0.2, 1.0 + seen.w * mix(0.5, 0.9, close) * (1.0 - snow));
    roughnessFactor = mix(mix(0.88 - 0.2 * clamp(seen.w, 0.0, 1.0), 1.0, mossy), 0.82, snow);
    float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    vec3 sky = mix(vec3(0.4, 0.55, 0.8) * (0.05 + 0.1 * max(out_.y, 0.0)), uAuroraTint * (0.35 + 0.65 * out_.y) * 0.085, snow);
    totalEmissiveRadiance += diffuseColor.rgb * sky + (1.0 - snow) * vec3(0.02, 0.04, 0.05) * rim * (0.3 + 0.7 * mid);
    float spark = h31(floor(vObj * 70.0));
    totalEmissiveRadiance += vec3(0.5, 0.65, 0.9) * step(0.997, spark) * snow * (0.5 + 0.5 * sin(uTime * 2.3 + spark * 40.0));
  }
`

/**
 * Far off the rock is drawn from a lighter skin (elfRockBuild's `rockFar`). So that the one is not there one step and
 * the other the next, the two are drawn together over a few metres and share the pixels out between them: `x` of
 * this is the share the nearer skin keeps (1 close by, 0 far off). ElfRock.tsx sets it by how far the walker is.
 */
export const ROCK_SHARE = { value: 1 }
/** The same screen-door as the wood's and the cairns': a pixel belongs to the nearer skin when its number is under the share */
const SHARED = (far: boolean) => /* glsl */ `
  float doorR = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (${far ? 'doorR < uRockShare' : 'doorR >= uRockShare'}) discard;
`

/**
 * What the elf rock itself is drawn with: photographed rock laid over its skin from three sides, coarse for the
 * crags and fine for the grain, the scanned stones (`aLook.z` 1, their place on rocks.glb's picture in xy) with their
 * own picture, then lichen, moss and snow. `rocks` is that picture (stoneSurface's `rockPictures`). `far` makes it
 * the lighter skin's: it takes the pixels the nearer skin leaves.
 */
export function elfRockLook(scans: Scans, rocks: THREE.Texture, far = false): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uScanSnow: { value: scans.snow },
      uScanRock: { value: scans.rock },
      uScanTurf: { value: scans.turf },
      uRocks: { value: rocks },
      uAuroraTint: worldUniforms.uAuroraTint,
      uTime: worldUniforms.uTime,
      uRockShare: ROCK_SHARE,
    })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aLook;\nvarying vec3 vLook, vObj;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLook = aLook;\n  vObj = position;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${PARS}\nuniform float uRockShare;\nvoid main() {${SHARED(far)}`).replace('#include <emissivemap_fragment>', FRAGMENT)
  }
  material.customProgramCacheKey = () => `elf-rock-look${far ? '-far' : ''}`
  material.userData.scanned = true
  return material
}
