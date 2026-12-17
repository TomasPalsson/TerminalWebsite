import * as THREE from 'three'

/** Fur is the same skin drawn again and again, each copy a little further out and with more of it cut away */
export type FurUniforms = {
  uShells: { value: number }
  uTime: { value: number }
  /** 0 asleep … 1 head up and looking */
  uAwake: { value: number }
  uEar: { value: THREE.Vector2 }
  uGlow: { value: number }
}

export const furUniforms = (shells: number): FurUniforms => ({
  uShells: { value: shells },
  uTime: { value: 0 },
  uAwake: { value: 0 },
  uEar: { value: new THREE.Vector2() },
  uGlow: { value: 0 },
})

/** Turn of the raised head: pitch up, and round towards the camera. Features on the face use the same numbers. */
export const HEAD_LIFT = { pitch: -0.26, yaw: 0.22, rise: 0.026 } as const

const NOISE = /* glsl */ `
  float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash31(i), hash31(i + e.yxx), f.x), mix(hash31(i + e.xyx), hash31(i + e.yyx), f.x), f.y),
               mix(mix(hash31(i + e.xxy), hash31(i + e.yxy), f.x), mix(hash31(i + e.xyy), hash31(i + e.yyy), f.x), f.y), f.z);
  }
`

const VERTEX_HEAD = (neck: readonly number[], earBase: readonly number[]) => /* glsl */ `
  attribute vec4 aRig;
  uniform float uTime, uAwake, uShells;
  uniform vec2 uEar;
  varying vec3 vRest;
  varying vec4 vRig;
  varying float vShell;
  varying float vWobble;
  ${NOISE}
  const vec3 NECK = vec3(${neck.map((n) => n.toFixed(4)).join(',')});
  const vec3 EARS = vec3(${earBase.map((n) => n.toFixed(4)).join(',')});
  mat3 aboutX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 aboutY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
  mat3 aboutZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
`

const VERTEX_BODY = /* glsl */ `
  vec3 transformed = position;
  vRest = position;
  vRig = aRig;
  // Outermost first, so whatever it covers is never shaded
  vShell = max(0.0, 1.0 - float(gl_InstanceID) / max(1.0, uShells - 1.0));
  vWobble = noise3(position * 26.0) * 2.6 + noise3(position * 60.0) * 0.8;
  // Combed back along the body and pulled down by its own weight
  vec3 comb = normalize(vec3(0.75, -0.45, -0.12));
  float hair = mix(0.0085, 0.0024, clamp(aRig.x * (0.75 + aRig.w * 0.25) + abs(aRig.z), 0.0, 1.0)) * mix(1.0, 1.25, aRig.y);
  transformed += normal * vShell * hair + comb * vShell * vShell * hair * 0.75 * (1.0 - aRig.x * 0.6);
  // Breathing: slow in, slower out
  float breath = sin(uTime * 1.5 + 0.6 * sin(uTime * 1.5));
  float ribs = smoothstep(0.17, 0.02, abs(position.x - 0.02)) * smoothstep(0.02, 0.11, position.y) * (1.0 - aRig.x);
  transformed += normal * breath * 0.0026 * ribs;
  if (aRig.z != 0.0) {
    float flick = aRig.z < 0.0 ? uEar.x : uEar.y;
    vec3 base = vec3(EARS.x + aRig.z * EARS.z, EARS.y, position.z);
    transformed = base + aboutZ(flick * 0.35 * aRig.z) * (transformed - base);
  }
  if (aRig.y > 0.0) {
    float hang = smoothstep(0.35, 1.0, aRig.y);
    transformed.z += sin(uTime * 0.9 - aRig.y * 2.4) * 0.026 * hang * hang;
    transformed.x += (sin(uTime * 0.63 - aRig.y * 1.7) * 0.5 + 0.5) * 0.014 * hang * hang;
  }
  if (aRig.x > 0.0) {
    float lift = uAwake * aRig.x;
    transformed = NECK + aboutY(${HEAD_LIFT.yaw.toFixed(3)} * lift) * aboutX(${HEAD_LIFT.pitch.toFixed(3)} * lift) * (transformed - NECK);
    transformed.y += ${HEAD_LIFT.rise.toFixed(3)} * lift;
  }
`

const FRAGMENT_HEAD = /* glsl */ `
  uniform float uGlow;
  varying vec3 vRest;
  varying vec4 vRig;
  varying float vShell;
  varying float vWobble;
  ${NOISE}
  /** Ginger tabby: bands round the body, rings on the tail, pale chin and socks */
  vec3 coat() {
    vec3 light = vec3(0.80, 0.37, 0.12), dark = vec3(0.40, 0.125, 0.030), cream = vec3(0.88, 0.76, 0.58);
    float bands = vRig.y > 0.0 ? sin(vRig.y * 42.0) : mix(sin(vRest.x * 105.0 + vRest.z * 22.0 + vWobble), sin(vRest.x * 210.0 + vWobble * 0.6), vRig.x);
    float back = vRig.y > 0.0 ? 1.0 : smoothstep(0.02, 0.085, vRest.y);
    vec3 fur = mix(light, dark, smoothstep(-0.1, 0.75, bands) * back * 0.82);
    fur = mix(fur, light * 1.12, (1.0 - back) * 0.5);
    return mix(fur, cream, vRig.w);
  }
`

const FRAGMENT_BODY = /* glsl */ `
  // Warped so the strands never line up in rows
  vec3 strand = vRest * 620.0 + sin(vRest.yzx * 230.0 + 2.1 * sin(vRest.zxy * 140.0));
  strand = strand * mat3(0.79, -0.47, 0.39, 0.60, 0.70, -0.38, -0.10, 0.54, 0.84);
  vec3 cell = floor(strand);
  float length_ = 0.45 + 0.55 * hash31(cell);
  float clump = noise3(vRest * 150.0);
  float off = length(fract(strand) - 0.5);
  // Every strand tapers; the innermost copy is solid skin
  if (vShell > 0.001 && (vShell > length_ * (0.55 + clump * 0.6) || off > mix(0.95, 0.3, vShell))) discard;
  diffuseColor.rgb = coat() * mix(0.34, 1.12, pow(max(vShell, 0.0), 0.8)) * (0.82 + 0.36 * hash31(cell + 7.0));
  if (vRig.z != 0.0 && vShell < 0.2) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.30, 0.24), 0.55);
`

/** Light leaking through the tips where the fur turns away from the viewer */
const FRAGMENT_RIM = /* glsl */ `
  #include <lights_fragment_end>
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5) * vShell;
  reflectedLight.directDiffuse *= 1.0 + rim * 0.9;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (rim * 0.10 + uGlow * 0.25);
`

export function furMaterial(uniforms: FurUniforms, neck: readonly number[], earBase: readonly number[]): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.6, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD(neck, earBase)}`).replace('#include <begin_vertex>', VERTEX_BODY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <map_fragment>', FRAGMENT_BODY)
      .replace('#include <lights_fragment_end>', FRAGMENT_RIM)
  }
  return material
}
