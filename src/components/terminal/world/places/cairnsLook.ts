import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

/**
 * What only a cairn needs of its material. A cairn's stones are a hand from its own lantern, far nearer than any other
 * lit stone in the world (the star hill's wall is a metre from its fires), so drawn plainly their tops burn out orange
 * and their sides are black. `aCairn` says of each corner x whether snow may lie there (a ledge, clear of the stone
 * above and of the lantern's warmth) and y how many metres it is from the flame. With those:
 * the stone answers the lantern as if it stood no nearer than NEAR, its sides take the light the snow round it
 * throws back up (warm from the lantern, blue from the night), and snow is laid pixel by pixel on what faces up: thin and blue at its edge, a cap further in.
 * Far off the whole pile thins out before it is let go (`CAIRN_FADE`).
 */
const NEAR = 0.7

/**
 * A cairn's stones are let go far off (cairnsBuild's `stonesShown`). So that they are not there one step and gone
 * the next, they thin out before that, pixel by pixel, between these two distances from the eye: `x` whole, `y` gone.
 * Cairns.tsx keeps it at what the device affords.
 */
export const CAIRN_FADE = { value: new THREE.Vector2(50, 59) }
/** How far short of where the stones are let go they have thinned to nothing, and over how many metres they thin */
export const FADE = { short: 3, over: 10 } as const

const PARS = /* glsl */ `
  uniform vec3 uCairnSky;
  uniform vec2 uCairnFade;
  varying vec2 vCairn;
  float cairnHash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float cairnNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(cairnHash(i), cairnHash(i + vec3(1, 0, 0)), f.x), mix(cairnHash(i + vec3(0, 1, 0)), cairnHash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(cairnHash(i + vec3(0, 0, 1)), cairnHash(i + vec3(1, 0, 1)), f.x), mix(cairnHash(i + vec3(0, 1, 1)), cairnHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`

const FRAGMENT = /* glsl */ `
  {
    float keptC = 1.0 - smoothstep(uCairnFade.x, uCairnFade.y, length(vViewPosition));
    if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= keptC) discard;
    vec3 atC = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
    vec3 leanC = inverseTransformDirection(normal, viewMatrix);
    vec3 flatC = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    // Snow lies on what faces up: the stone's own roughness breaks its edge, and it thins out rather than stops
    float crumb = cairnNoise(atC * 11.0) * 0.6 + cairnNoise(atC * 37.0) * 0.4;
    float lie = vCairn.x * smoothstep(0.48, 0.95, mix(flatC.y, leanC.y, 0.5) + (crumb - 0.5) * 0.32);
    float cover = smoothstep(0.0, 0.5, lie), cap = smoothstep(0.3, 0.9, lie);
    // The stone answers the lantern as if no nearer than NEAR, and its sides take what the lit snow throws back
    float nearK = clamp(pow(vCairn.y / ${NEAR.toFixed(2)}, 1.7), 0.08, 1.0);
    vec3 stone = diffuseColor.rgb;
    vec3 thrown = vec3(1.0, 0.52, 0.22) * 0.2 * smoothstep(0.1, 0.7, vCairn.y) + vec3(0.45, 0.6, 0.85) * 0.06;
    totalEmissiveRadiance += stone * thrown * (0.75 - 0.25 * flatC.y) * (1.0 - cover);
    // Under the cap's lip the stone is in its shadow
    stone *= 1.0 - 0.4 * cover * (1.0 - cap);
    // Thin snow shows the dark stone through and is blue with the sky; the cap is whiter, never as white as lit paper
    vec3 snowC = mix(vec3(0.36, 0.45, 0.62), vec3(0.7, 0.77, 0.88), cap) * (0.9 + 0.2 * crumb);
    diffuseColor.rgb = mix(stone * nearK, snowC * nearK * 0.42, cover);
    totalEmissiveRadiance += snowC * (vec3(0.4, 0.55, 0.8) * 0.06 * (0.4 + 0.6 * flatC.y) + uCairnSky * 0.05) * cover;
    // A cap is rounder than the stone under it
    vec3 upC = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
    normal = normalize(mix(normal, normalize(nonPerturbedNormal + upC * 0.6), cap * 0.85));
    roughnessFactor = mix(roughnessFactor, 0.92, cover);
  }
  #include <lights_physical_fragment>
`

/** Lays the above on a material made by fineLook.ts, which must be the cairns' own */
export function cairnLook<T extends THREE.MeshStandardMaterial>(material: T): T {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.uCairnSky = worldUniforms.uAuroraTint
    shader.uniforms.uCairnFade = CAIRN_FADE
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec2 aCairn;\nvarying vec2 vCairn;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCairn = aCairn;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${PARS}\nvoid main() {`).replace('#include <lights_physical_fragment>', FRAGMENT)
  }
  const stone = material.customProgramCacheKey()
  material.customProgramCacheKey = () => `${stone}-cairn`
  return material
}
