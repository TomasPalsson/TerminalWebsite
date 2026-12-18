import * as THREE from 'three'
import { HIPS, NECK, SHOULDER } from './sealsShape'
import { wetSkin } from './whaleMaterial'

/** How one seal holds itself right now; written once a frame by Seals. x head and neck up, y head turned, z hind end up, w a flipper waving */
export type SealPose = { uPose: { value: THREE.Vector4 }; uBreath: { value: number } }

export const sealPose = (): SealPose => ({ uPose: { value: new THREE.Vector4() }, uBreath: { value: 0 } })

const vec = (v: THREE.Vector3) => `vec3(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`

/** The three turns the body is bent by: `P` is a point about a joint or a direction, and comes back turned */
const TURNS = /* glsl */ `
  attribute float aFlip;
  uniform vec4 uPose;
  uniform float uBreath;
  vec3 sealAboutX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
  vec3 sealAboutY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
  vec3 sealAboutZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
`

/** How far along each bend a vertex is: the neck takes the lift over its length, the head alone turns, the hind end curls up */
const BEND_NORMAL = /* glsl */ `
  #include <beginnormal_vertex>
  float neckK = smoothstep(0.16, 0.62, position.z);
  float headK = smoothstep(0.34, 0.68, position.z);
  float hindK = smoothstep(-0.05, -0.78, position.z);
  float wave = max(aFlip, 0.0) * uPose.w * 1.15;
  objectNormal = sealAboutY(objectNormal, uPose.y * headK);
  objectNormal = sealAboutX(objectNormal, -uPose.x * neckK);
  objectNormal = sealAboutX(objectNormal, uPose.z * hindK);
  objectNormal = sealAboutZ(objectNormal, wave);
`

const BEND_POSITION = /* glsl */ `
  #include <begin_vertex>
  // The chest fills and empties
  float chest = smoothstep(-0.6, -0.1, position.z) * smoothstep(0.55, 0.1, position.z);
  transformed.xy *= 1.0 + uBreath * chest;
  transformed = sealAboutZ(transformed - ${vec(SHOULDER)}, wave) + ${vec(SHOULDER)};
  transformed.z -= wave * 0.06;
  vec3 neck = ${vec(NECK)};
  transformed = sealAboutY(transformed - neck - vec3(0.0, 0.0, 0.12), uPose.y * headK) + neck + vec3(0.0, 0.0, 0.12);
  transformed = sealAboutX(transformed - neck, -uPose.x * neckK) + neck;
  transformed = sealAboutX(transformed - ${vec(HIPS)}, uPose.z * hindK) + ${vec(HIPS)};
`

/** One seal's skin: the model's own painting, tinted, wet under the sky, bent in the vertex shader by its own pose */
export function sealMaterial(map: THREE.Texture | null, tint: string, pose: SealPose): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map, color: tint, roughness: 0.5, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pose)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${TURNS}`)
      .replace('#include <beginnormal_vertex>', BEND_NORMAL)
      .replace('#include <begin_vertex>', BEND_POSITION)
    wetSkin(shader)
  }
  return material
}
