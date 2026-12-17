import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { COAT, NOISE } from './horsesCoat'
import { HORSES, POSE_GLSL, SKIN_POSE } from './horsesGlsl'
import { HAIR_FRAGMENT, HAIR_VERTEX } from './horsesHairShader'

/** What the CPU tells the shaders every frame, one slot a horse (legs: four a horse). Slots hold:
 * place: x, y, z, heading · tilt: pitch, roll, bob, shiver · neck: bend, flex, yaw, breath
 * ears: pitch left, pitch right, turn left, turn right · tail: swish, lift, scale · air: wind in horse space, gust
 * leg: hip, knee, fetlock */
export type HorseUniforms = {
  uTime: { value: number }
  uShells: { value: number }
  uTint: { value: THREE.Color }
  uPlace: { value: THREE.Vector4[] }
  uTilt: { value: THREE.Vector4[] }
  uNeck: { value: THREE.Vector4[] }
  uEars: { value: THREE.Vector4[] }
  uTail: { value: THREE.Vector4[] }
  uAir: { value: THREE.Vector4[] }
  uLeg: { value: THREE.Vector4[] }
}

const slots = (n: number, init?: (i: number) => [number, number, number, number]) => ({
  value: Array.from({ length: n }, (_, i) => new THREE.Vector4(...(init ? init(i) : [0, 0, 0, 0]))),
})

export function horseUniforms(): HorseUniforms {
  return {
    uTime: worldUniforms.uTime,
    uShells: { value: 3 },
    uTint: worldUniforms.uAuroraTint,
    uPlace: slots(HORSES),
    uTilt: slots(HORSES),
    uNeck: slots(HORSES),
    uEars: slots(HORSES),
    uTail: slots(HORSES, () => [0, 0, 1, 0]),
    uAir: slots(HORSES),
    uLeg: slots(HORSES * 4),
  }
}

const SKIN_VERTEX_HEAD = /* glsl */ `
  attribute vec4 aRig;
  attribute vec4 aTone;
  uniform float uShells;
  varying vec3 vRest;
  varying vec4 vRig;
  varying float vShell;
  varying float vHorse;
  varying float vUp;
  varying float vWobble;
  varying vec2 vPatch;
  ${NOISE}
  ${POSE_GLSL}
  ${SKIN_POSE}
`

/** Layers go round the herd: instance i is horse i % 3, layer i / 3, the outermost layer first */
const SKIN_NORMAL = /* glsl */ `
  int hIdx = gl_InstanceID - (gl_InstanceID / ${HORSES}) * ${HORSES};
  float layer = float(gl_InstanceID / ${HORSES});
  vShell = uShells > 1.5 ? max(0.0, 1.0 - layer / (uShells - 1.0)) : 0.0;
  vRest = position;
  vRig = aRig;
  vHorse = float(hIdx);
  vWobble = noise3(position * 26.0) * 2.6 + noise3(position * 60.0) * 0.8;
  // Big markings are smooth: cheaper per vertex than per pixel
  vPatch = vec2(noise3(position * vec3(2.1, 2.9, 1.9) + vec3(4.0, 1.0, 7.0)) + 0.45 * noise3(position * 6.0), noise3(position * 5.0));
  vec3 skinAt = position;
  vec3 skinOut = normalize(normal);
  // The coat is combed down and a little back, and lies thicker under the belly and jaw
  skinAt += skinOut * vShell * aTone.y + vec3(0.0, -0.7, -0.3) * vShell * vShell * aTone.y * 0.45;
  poseSkin(hIdx, aRig, aTone, skinAt, skinOut);
  vUp = skinOut.y;
  vec3 objectNormal = skinOut;
`

const SKIN_FRAGMENT_HEAD = /* glsl */ `
  uniform vec3 uTint;
  varying vec3 vRest;
  varying vec4 vRig;
  varying float vShell;
  varying float vHorse;
  varying float vUp;
  varying float vWobble;
  varying vec2 vPatch;
  ${NOISE}
  ${COAT}
  const float SNOW[3] = float[3](0.55, 0.85, 0.6);
`

/** Short winter coat: strands that taper, with snow lying on whatever faces up */
const SKIN_FRAGMENT = /* glsl */ `
  int hh = int(vHorse + 0.5);
  vec3 strand = vRest * 800.0 + sin(vRest.yzx * 300.0 + 2.1 * sin(vRest.zxy * 180.0));
  strand = strand * mat3(0.79, -0.47, 0.39, 0.60, 0.70, -0.38, -0.10, 0.54, 0.84);
  vec3 cell = floor(strand);
  float reach = 0.45 + 0.55 * hash31(cell);
  float clump = hash31(cell + 11.0);
  float off = length(fract(strand) - 0.5);
  if (vShell > 0.001 && (vShell > reach * (0.55 + clump * 0.6) || off > mix(0.95, 0.42, vShell))) discard;
  Hide hide = coat(hh, vRest, vRig, vWobble, vPatch);
  vec3 col = hide.color * mix(0.86, 1.06, pow(max(vShell, 0.0), 0.8)) * (0.92 + 0.16 * hash31(cell + 7.0));
  float drift = noise3(vRest * 31.0);
  float snow = smoothstep(0.5, 0.9, vUp) * (0.4 + 0.6 * drift) * mix(0.3, 1.0, smoothstep(0.85, 1.25, vRest.y)) * SNOW[hh];
  snow *= mix(0.6, 1.0, vShell) * (1.0 - hide.eye);
  col = mix(col, lin(vec3(0.62, 0.72, 0.86)), pow(vShell, 2.0) * 0.4 * drift);
  diffuseColor.rgb = mix(col, lin(vec3(0.86, 0.91, 0.97)), snow * 0.9);
`

/** Frost on the tips where the coat turns from the viewer, and a cold light from the aurora on the dark ones */
const SKIN_RIM = /* glsl */ `
  #include <lights_fragment_end>
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2);
  reflectedLight.directDiffuse *= 1.0 + rim * vShell * 0.6;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.09 + (diffuseColor.rgb * 0.12 + uTint * 0.16) * rim * (0.35 + vShell * 0.65);
  // Night sky on a dark coat: a cold blue lift from above so the black horse keeps its shape
  reflectedLight.indirectDiffuse += vec3(0.012, 0.02, 0.034) * (0.4 + 0.6 * vUp) * (1.0 - hide.eye);
`

/** Hair is thin and lets the sky through: a little light from everywhere, colder at the edges */
const HAIR_RIM = /* glsl */ `
  #include <lights_fragment_end>
  float edge = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.22 + uTint * edge * 0.1;
`

function bind(shader: { uniforms: Record<string, { value: unknown }> }, uniforms: HorseUniforms) {
  Object.assign(shader.uniforms, uniforms)
}

/** The coat: the whole herd drawn once for each layer of hair, in one instanced draw */
export function furMaterial(uniforms: HorseUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.5, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    bind(shader, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_VERTEX_HEAD}`)
      .replace('#include <beginnormal_vertex>', SKIN_NORMAL)
      .replace('#include <begin_vertex>', 'vec3 transformed = skinAt;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${SKIN_FRAGMENT_HEAD}`)
      .replace('#include <map_fragment>', SKIN_FRAGMENT)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.06, hide.eye);')
      .replace('#include <lights_fragment_end>', SKIN_RIM)
  }
  return material
}

/** What the moon sees of a horse: the bare body in its pose, one instance each */
export function shadowMaterial(uniforms: HorseUniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = (shader) => {
    bind(shader, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aRig;\nattribute vec4 aTone;\n${NOISE}\n${POSE_GLSL}\n${SKIN_POSE}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vec3 shadowN = normal; poseSkin(gl_InstanceID, aRig, aTone, transformed, shadowN);')
  }
  return material
}

/** Mane, tail, forelock and feathering */
export function hairMaterial(uniforms: HorseUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide, envMapIntensity: 0.5 })
  material.onBeforeCompile = (shader) => {
    bind(shader, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${HAIR_VERTEX.head}`)
      .replace('#include <beginnormal_vertex>', HAIR_VERTEX.normal)
      .replace('#include <begin_vertex>', 'vec3 transformed = hairAt;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uTint;\n${HAIR_FRAGMENT.head}`)
      .replace('#include <map_fragment>', HAIR_FRAGMENT.body)
      .replace('#include <lights_fragment_end>', HAIR_RIM)
  }
  return material
}
