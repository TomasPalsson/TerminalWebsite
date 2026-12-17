import * as THREE from 'three'
import { NECK } from './farmSheepShape'
import { worldUniforms } from '../worldUniforms'

/** Sheep in the flock: instance i of the fleece belongs to sheep i % COUNT and is shell floor(i / COUNT) */
export const COUNT = 8

export type SheepUniforms = { uTime: { value: number }; uShells: { value: number } }

export const sheepUniforms = (shells: number): SheepUniforms => ({ uTime: worldUniforms.uTime, uShells: { value: shells } })

const f3 = (v: readonly number[]) => v.map((n) => n.toFixed(4)).join(',')

/**
 * Per instance: aPose (leg phase, walking 0..1, head turn, head pitch) and aMood (chewing, shaking, horns, seed).
 * Legs swing in diagonal pairs, the head turns on the neck, the jaw works: all in the vertex shader.
 */
const RIG = /* glsl */ `
  attribute vec4 aPose;
  attribute vec4 aMood;
  uniform float uTime, uShells;
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
  const vec3 NECK = vec3(${f3(NECK)});
  vec3 hipOf(float idx) { return vec3(idx < 0.5 || (idx > 1.5 && idx < 2.5) ? 0.115 : -0.115, 0.44, idx < 1.5 ? 0.17 : -0.2); }
  float legPhase(float idx) { return aPose.x + ((idx < 0.5 || idx > 2.5) ? 0.0 : 3.14159); }
  mat3 rigRot(float part) {
    if (part > 0.5 && part < 4.5) return rotX(-0.48 * sin(legPhase(part - 1.0)) * aPose.y);
    if (part > 4.5) return rotY(aPose.z) * rotX(aPose.w);
    return mat3(1.0);
  }
  vec3 rigMove(vec3 p, float part) {
    float walk = aPose.y;
    float bob = sin(aPose.x * 2.0) * 0.012 * walk;
    if (part > 0.5 && part < 4.5) {
      vec3 hip = hipOf(part - 1.0);
      float low = clamp(1.0 - p.y / 0.44, 0.0, 1.0);
      p = hip + rigRot(part) * (p - hip);
      p.y += max(0.0, cos(legPhase(part - 1.0))) * 0.055 * walk * low * low + bob * (1.0 - low);
      return p;
    }
    p.y += bob;
    if (part > 4.5) {
      if (part > 5.5 && aMood.z < 0.5) return NECK;
      float jaw = smoothstep(0.572, 0.532, p.y) * smoothstep(0.59, 0.67, p.z) * aMood.x * float(part < 5.5);
      p.y -= max(0.0, sin(uTime * 8.5 + aMood.w * 20.0)) * 0.011 * jaw;
      p.x += sin(uTime * 4.2 + aMood.w * 9.0) * 0.006 * jaw;
      p.z += sin(aPose.x) * 0.01 * walk;
      p = NECK + rigRot(part) * (p - NECK);
    }
    // A pat: the whole animal shudders
    float a = sin(uTime * 34.0 + aMood.w) * 0.06 * aMood.y;
    return vec3(cos(a) * p.x + sin(a) * p.z, p.y, -sin(a) * p.x + cos(a) * p.z);
  }
`

const FLEECE_VERTEX = /* glsl */ `
  vec3 transformed = position;
  vRest = position;
  vShell = floor(float(gl_InstanceID) / ${COUNT}.0) / max(1.0, uShells - 1.0);
  float hang = smoothstep(0.62, 0.3, position.y);
  float hair = 0.07 * (0.75 + 0.55 * hang);
  transformed += normal * vShell * hair;
  // Long wool hangs, sways, and flies out when the animal shakes
  transformed.y -= vShell * vShell * hair * (0.35 + 0.35 * hang);
  float sway = sin(uTime * 0.9 + position.z * 3.0 + aMood.w * 7.0) * 0.006 + sin(uTime * 38.0 + position.z * 11.0 + aMood.w) * 0.02 * aMood.y;
  transformed.x += sway * vShell * vShell;
  transformed += normal * sin(uTime * 1.6 + aMood.w * 3.0) * 0.0035 * smoothstep(0.35, 0.6, position.y);
  transformed = rigMove(transformed, 0.0);
  vWool = aWool;
`

const FLEECE_FRAGMENT = /* glsl */ `
  float lockLength = 0.35 + 0.65 * hash31(floor(vec3(vRest.x * 26.0, vRest.y * 9.0, vRest.z * 26.0)));
  vec3 strand = vec3(vRest.x * 92.0, vRest.y * 34.0, vRest.z * 92.0) + sin(vRest.yzx * 61.0 + 2.0 * sin(vRest.zxy * 47.0)) * 0.9;
  vec3 cell = floor(strand);
  float own = hash31(cell);
  float fibre = length((fract(strand) - 0.5) * vec3(1.0, 0.45, 1.0));
  float clump = noise3(vRest * vec3(17.0, 8.0, 17.0));
  if (vShell > 0.001 && (vShell > (0.35 + 0.6 * own) * lockLength * (0.7 + clump * 0.6) + 0.1 || fibre > mix(0.9, 0.3, vShell))) discard;
  float under = mix(0.28, 1.1, pow(max(vShell, 0.0), 0.75));
  float dirt = mix(0.72, 1.0, smoothstep(0.22, 0.5, vRest.y));
  diffuseColor.rgb = vWool * under * dirt * (0.84 + 0.32 * own) * (0.9 + 0.2 * clump);
`

const NOISE = /* glsl */ `
  float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash31(i), hash31(i + e.yxx), f.x), mix(hash31(i + e.xyx), hash31(i + e.yyx), f.x), f.y),
               mix(mix(hash31(i + e.xxy), hash31(i + e.yxy), f.x), mix(hash31(i + e.xyy), hash31(i + e.yyy), f.x), f.y), f.z);
  }
`

/** Light that leaks through the tips of fleece turned away from the eye */
const RIM = /* glsl */ `
  #include <lights_fragment_end>
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2) * vShell;
  reflectedLight.directDiffuse *= 1.0 + rim * 0.8;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * 0.12;
`

/** The fleece: the sheep's coat drawn once more for every shell, each a little further out and with more of it cut away */
export function fleeceMaterial(uniforms: SheepUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.5 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aWool;\nvarying vec3 vRest;\nvarying vec3 vWool;\nvarying float vShell;\n${RIG}`)
      .replace('#include <begin_vertex>', FLEECE_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest;\nvarying vec3 vWool;\nvarying float vShell;\n${NOISE}`)
      .replace('#include <map_fragment>', FLEECE_FRAGMENT)
      .replace('#include <lights_fragment_end>', RIM)
  }
  return material
}

const CORE_VERTEX = /* glsl */ `
  vec3 transformed = rigMove(position - normal * (aRig.x < 0.5 ? 0.012 : 0.0), aRig.x);
  vPart = aRig.x;
  vFlag = aRig.w;
  vTone = aTone;
  vWool = aWool;
  vSkin = aSkin;
`

const CORE_COLOUR = /* glsl */ `
  vec3 col = vPart < 0.5 ? vWool * 0.42 : vPart > 5.5 ? vTone : vSkin * vTone;
  if (vFlag > 0.5 && vFlag < 1.5) col = vec3(0.5, 0.36, 0.07);
  else if (vFlag > 1.5 && vFlag < 2.5) col = vec3(0.008);
  else if (vFlag > 2.5) col = vSkin * 0.3 + vec3(0.03, 0.012, 0.012);
  diffuseColor.rgb = col;
`

/** Bare sheep under the wool: legs, face, horns; one draw for all eight */
export function sheepMaterial(uniforms: SheepUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.75, envMapIntensity: 0.5 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aRig;\nattribute vec3 aTone;\nattribute vec3 aWool;\nattribute vec3 aSkin;\nvarying float vPart;\nvarying float vFlag;\nvarying vec3 vTone;\nvarying vec3 vWool;\nvarying vec3 vSkin;\n${RIG}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = rigRot(aRig.x) * vec3(normal);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif')
      .replace('#include <begin_vertex>', CORE_VERTEX)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vPart;\nvarying float vFlag;\nvarying vec3 vTone;\nvarying vec3 vWool;\nvarying vec3 vSkin;`)
      .replace('#include <map_fragment>', CORE_COLOUR)
  }
  return material
}

/** What the moon sees of a sheep: the same legs, head and horns the eye sees, so the shadow walks and nods with it */
export function sheepShadowMaterial(uniforms: SheepUniforms): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aRig;\n${RIG}`)
      .replace('#include <begin_vertex>', 'vec3 transformed = rigMove(position, aRig.x);')
  }
  return material
}
