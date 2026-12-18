import * as THREE from 'three'
import { SCAN_PARS, type Scans } from '../scans'
import { Y0 } from './farmParts'
import { LOOK } from './farmSurface'

const PARS = /* glsl */ `
  uniform sampler2D uScanSnow, uScanRock, uScanWood, uScanHay, uScanTurf;
  varying vec3 vLook;
  ${SCAN_PARS}
  /** A scan laid on by its own corners: xyz which way the surface leans there, in the world; w how light it is */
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

/** Snow, stone and turf, told apart by colour and looked up from three sides, as scans.ts does for the other places */
const PLAIN = /* glsl */ `
  vec3 dx = dFdx(at), dy = dFdy(at);
  vec3 side = scanSides(out_);
  float white = smoothstep(0.34, 0.6, min(vColor.r, min(vColor.g, vColor.b)));
  float green = (1.0 - white) * smoothstep(1.1, 1.5, vColor.g / max(vColor.b, 0.002));
  float grey = 1.0 - white - green;
  if (white > 0.02) seen += scanFrom(uScanSnow, at / 1.5, side, dx / 1.5, dy / 1.5) * white * vec4(vec3(0.7), 0.12);
  if (grey > 0.02) seen += scanFrom(uScanRock, at / 1.9, side, dx / 1.9, dy / 1.9) * grey * vec4(vec3(1.1), 0.75);
  if (green > 0.02) seen += scanFrom(uScanTurf, at / 0.9, side, dx / 0.9, dy / 0.9) * green * vec4(vec3(1.6), 0.9);
  smoothness = 0.18 * (1.0 - white);
`

/** Timber with its grain; on painted boards the paint has let go where the wood is cracked, most near the ground */
const WOOD = /* glsl */ `
  seen = scanAlong(uScanWood, vLook.xy, at, out_) * vec4(vec3(1.5), 1.5);
  if (kind > ${LOOK.wood}.5) {
    float patches = texture2D(uScanWood, vLook.xy * 0.21 + 0.37).b - 0.5;
    float height = clamp((at.y - ${Y0.toFixed(3)}) / 1.6, 0.0, 1.0);
    float bare = smoothstep(-0.1, -0.28, seen.w * 0.5 + patches * 1.5 + mix(-0.16, 0.14, height));
    vec3 timber = vec3(0.2, 0.18, 0.155) * (1.0 + seen.w * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 + seen.w * 0.3) * mix(0.72, 1.0, height), timber, bare);
    seen *= vec4(vec3(mix(0.55, 1.0, bare)), 0.0);
  }
  smoothness = 0.12;
`

/** Hay wound into a roll: paler where the stalks catch the light, brown in between */
const HAY = /* glsl */ `
  seen = scanAlong(uScanHay, vLook.xy, at, out_) * vec4(vec3(1.7), 0.0);
  float stalk = texture2D(uScanHay, vLook.xy).b;
  diffuseColor.rgb *= mix(vec3(0.45, 0.4, 0.3), vec3(1.6, 1.5, 1.25), smoothstep(0.2, 0.8, stalk));
`

const FRAGMENT = /* glsl */ `
  {
    vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 out_ = inverseTransformDirection(normal, viewMatrix);
    float kind = floor(vLook.z + 0.5);
    vec4 seen = vec4(0.0);
    float smoothness = 0.0;
    if (kind < ${LOOK.plain}.5) { ${PLAIN} }
    else if (kind < ${LOOK.paint}.5) { ${WOOD} }
    else if (kind < ${LOOK.hay}.5) { ${HAY} }
    else smoothness = 2.2;
    float close = 1.0 / (1.0 + length(vViewPosition) * 0.05);
    normal = normalize((viewMatrix * vec4(normalize(out_ + seen.xyz * close), 0.0)).xyz);
    diffuseColor.rgb *= max(0.15, 1.0 + seen.w * mix(0.6, 1.0, close));
    roughnessFactor = clamp(roughnessFactor - (seen.w + (kind > 3.5 ? 1.0 : 0.0)) * smoothness, 0.25, 1.0);
  }
  #include <lights_physical_fragment>
`

/**
 * The moon only lights what faces it; this lifts what faces up a little in the sky's blue, in each surface's own colour.
 * Pale straw gathers what light there is, so the bales keep some of their gold on the side the moon does not reach.
 */
const SKY = /* glsl */ `#include <emissivemap_fragment>
  float skyFacing = max(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0);
  float straw = step(${LOOK.hay - 0.5}, vLook.z) * step(vLook.z, ${LOOK.hay}.5);
  totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.4, 0.55, 0.8), vec3(0.7), straw) * (0.012 + 0.05 * straw + 0.07 * skyFacing);
`

/**
 * What all that never moves on the farm is drawn with: each part's photograph laid on it by `aLook` (farmSurface.ts),
 * boards along their grain, hay round its roll. It covers itself, so scans.ts is told to leave it alone.
 */
export function farmMaterial(scans: Scans): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uScanSnow: { value: scans.snow },
      uScanRock: { value: scans.rock },
      uScanWood: { value: scans.wood },
      uScanHay: { value: scans.hay },
      uScanTurf: { value: scans.turf },
    })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 aLook;\nvarying vec3 vLook;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLook = aLook;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${PARS}\nvoid main() {`)
      .replace('#include <emissivemap_fragment>', SKY)
      .replace('#include <lights_physical_fragment>', FRAGMENT)
  }
  material.customProgramCacheKey = () => 'farm-dressed'
  material.userData.scanned = true
  return material
}
