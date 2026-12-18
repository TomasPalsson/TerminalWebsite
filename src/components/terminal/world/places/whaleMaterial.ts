import * as THREE from 'three'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'

/** What the swimming looks like right now; written once a frame by Whale */
export const swim = {
  uPhase: { value: 0 },
  uBend: { value: 0.2 },
  uFlip: { value: 0 },
  uArch: { value: 0 },
}

import { SHOULDER as JOINT } from './whaleShape'

const SHOULDER = `vec3(sign(aFlip) * ${JOINT.x.toFixed(3)}, ${JOINT.y.toFixed(3)}, ${JOINT.z.toFixed(3)})`

/** The tail beats up and down, flippers swing out about the shoulder, the back arches before a dive */
const BEND_NORMAL = /* glsl */ `
  #include <beginnormal_vertex>
  float tailK = smoothstep(2.0, -6.0, position.z);
  float archK = pow(smoothstep(-0.5, -6.0, position.z), 1.6);
  float slope = cos(position.z * 0.55 - uPhase) * 0.55 * uBend * tailK * tailK;
  objectNormal.z -= slope * objectNormal.y;
  float swing = aFlip * uFlip * 1.05;
  if (aFlip != 0.0) {
    float c = cos(swing), s = sin(swing);
    objectNormal.xy = vec2(c * objectNormal.x - s * objectNormal.y, s * objectNormal.x + c * objectNormal.y);
  }
`

const BEND_POSITION = /* glsl */ `
  #include <begin_vertex>
  transformed.y += sin(position.z * 0.55 - uPhase) * uBend * tailK * tailK + 1.3 * uArch * archK;
  if (aFlip != 0.0) {
    vec3 q = transformed - ${SHOULDER};
    float c = cos(swing), s = sin(swing);
    q.xy = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    // Spread forward a little too
    q.z += abs(q.x) * uFlip * 0.18 * abs(aFlip);
    transformed = q + ${SHOULDER};
  }
`

/** Wet skin: the sky and the moon caught on it, strongest at the edges of the silhouette */
const WET = /* glsl */ `
  #include <emissivemap_fragment>
  vec3 toEye = normalize(vViewPosition);
  float facing = clamp(dot(normal, toEye), 0.0, 1.0);
  vec3 mirror = inverseTransformDirection(reflect(-toEye, normal), viewMatrix);
  float edge = pow(1.0 - facing, 3.0);
  float sheen = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
  vec3 up = inverseTransformDirection(normal, viewMatrix);
  // The sky glazes the upper side, a little green from the aurora and never more than a wash
  totalEmissiveRadiance += uAuroraTint * (sheen * 0.2 + edge * 0.28) * smoothstep(-0.25, 0.6, mirror.y);
  totalEmissiveRadiance += vec3(0.62, 0.74, 1.0) * pow(max(dot(mirror, MOON_DIR), 0.0), 38.0) * 0.8;
  // The belly is lit from below by the sea, which is green when the aurora is
  totalEmissiveRadiance += uAuroraTint * diffuseColor.rgb * 0.35 * smoothstep(0.1, -0.9, up.y);
  totalEmissiveRadiance += vec3(0.5, 0.64, 0.82) * edge * 0.12;
  // Skin is never quite black: the sky lifts it, most on top
  totalEmissiveRadiance += (diffuseColor.rgb * 0.5 + 0.006) * (vec3(0.05, 0.075, 0.1) + uAuroraTint * 0.07) * (0.5 + 0.5 * up.y);
`

/** Gives a standard material's shader the wet look: call from `onBeforeCompile`. The seals wear it too. */
export function wetSkin(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
  shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
  const moon = `const vec3 MOON_DIR = vec3(${MOON.toArray().map((v) => v.toFixed(5)).join(',')});`
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform vec3 uAuroraTint;\n${moon}`)
    .replace('#include <emissivemap_fragment>', WET)
}

/** Dark, wet and smooth; bends in the vertex shader. One material for the whole animal, painted by the model's own maps. */
export function whaleMaterial(skin: Pick<THREE.MeshStandardMaterial, 'map' | 'normalMap'>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: skin.map, normalMap: skin.normalMap, roughness: 0.42, metalness: 0.02 })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, swim)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFlip;\nuniform float uPhase, uBend, uFlip, uArch;')
      .replace('#include <beginnormal_vertex>', BEND_NORMAL)
      .replace('#include <begin_vertex>', BEND_POSITION)
    wetSkin(shader)
  }
  return material
}
