import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'

/** Shared GLSL: value noise, and bump mapping from any height seen through screen derivatives */
export const NOISE = /* glsl */ `
  float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float vn(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Two lattices laid across each other, so thresholds make round blots and not little squares
  float vn2(vec3 p) { return 0.5 * (vn(p) + vn(vec3(p.z * 0.8 + p.x * 0.6, p.y * 1.1, p.x * 0.8 - p.z * 0.6) * 1.31 + 17.0)); }
  float fbm(vec3 p) { return 0.5 * vn(p) + 0.25 * vn(p * 2.03) + 0.125 * vn(p * 4.1) + 0.0625 * vn(p * 8.3); }
`

const BUMP = /* glsl */ `
  vec3 bumpNormal(vec3 n, float h, float scale) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    float dx = dFdx(h) * scale, dy = dFdy(h) * scale;
    vec3 r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1);
    return normalize(abs(det) * n - sign(det) * (dx * r1 + dy * r2));
  }
`

type Stage = { vertexHead?: string; vertex?: string; normalVertex?: string; fragmentHead?: string; fragment?: string }

/** Adds our own code to a standard material at the points where it can still change colour, normal and roughness */
function extend(material: THREE.MeshStandardMaterial, name: string, stage: Stage, uniforms: Record<string, { value: unknown }> = {}) {
  // Without a key of its own, three would share one compiled program among all of these
  material.customProgramCacheKey = () => `elfRock-${name}`
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = worldUniforms.uTime
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\n${stage.vertexHead ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${stage.normalVertex ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${stage.vertex ?? ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\n${NOISE}${BUMP}${stage.fragmentHead ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${stage.fragment ?? ''}`)
  }
  return material
}

const ROCK_FRAG = /* glsl */ `
  vec3 wn0 = inverseTransformDirection(normal, viewMatrix);
  float big = fbm(vObj * 1.6);
  float mid = fbm(vObj * 6.5 + 3.0);
  float fine = 1.0 - smoothstep(0.003, 0.01, fwidth(vObj.x + vObj.y + vObj.z));
  float pore = smoothstep(0.4, 0.95, vn2(vObj * 40.0 + 7.0)) * fine;
  float snowEdge = 0.46 + (fbm(vObj * 4.5 + 11.0) - 0.5) * 0.45;
  float snow = smoothstep(snowEdge, snowEdge + 0.16, wn0.y);
  normal = bumpNormal(normal, mid * 0.6 - pore * 0.3, 0.014);
  normal = normalize(mix(normal, normalize(vNormal), snow * 0.75));
  vec3 rock = mix(vec3(0.13, 0.125, 0.14), vec3(0.23, 0.21, 0.21), mid);
  rock = mix(rock, vec3(0.24, 0.14, 0.1), smoothstep(0.55, 0.85, sin(vObj.y * 7.0 + big * 6.0) * 0.5 + 0.5) * 0.4);
  rock *= 1.0 - pore * 0.3;
  float mossN = fbm(vObj * 2.4 + 5.0);
  float moss = smoothstep(0.44, 0.58, mossN + wn0.y * 0.2 - vObj.y * 0.05 + (mid - 0.5) * 0.25) * smoothstep(-0.3, 0.3, wn0.y);
  rock = mix(rock, mix(vec3(0.05, 0.13, 0.07), vec3(0.14, 0.25, 0.12), mid), moss);
  rock = mix(rock, vec3(0.3, 0.26, 0.09), smoothstep(0.62, 0.8, vn2(vObj * 30.0 + 2.0)) * 0.4 * (1.0 - snow));
  diffuseColor.rgb = mix(rock, vec3(0.87, 0.91, 0.96), snow);
  roughnessFactor = mix(0.94, 0.8, snow);
  // Sky fill and a cold rim, so the side the lamps never reach still reads as stone and not as a hole
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += (1.0 - snow) * (vec3(0.014, 0.024, 0.04) * (0.55 + 0.45 * wn0.y) + vec3(0.03, 0.06, 0.07) * rim * (0.4 + 0.6 * mid)) * (0.6 + 0.8 * mid);
  float glint = step(0.997, h31(floor(vObj * 70.0))) * snow * (0.5 + 0.5 * sin(uTime * 2.3 + h31(floor(vObj * 70.0)) * 40.0));
  totalEmissiveRadiance += vec3(0.5, 0.65, 0.9) * glint;
`

export function rockMaterial() {
  return extend(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 }), 'rock', {
    vertexHead: 'varying vec3 vObj;',
    vertex: 'vObj = position;',
    fragmentHead: 'varying vec3 vObj;',
    fragment: ROCK_FRAG,
  })
}

/** Turning parts: mill wheel (1), bell (2), washing (3), hanging lantern (4) */
const MOVE_HEAD = /* glsl */ `
  attribute vec4 aMove; attribute vec4 aAxis;
  uniform float uBell;
  varying vec3 vObj; varying float vBrass;
  mat3 turnAbout(vec3 a, float r) {
    float c = cos(r), s = sin(r), t = 1.0 - c;
    return mat3(t*a.x*a.x + c, t*a.x*a.y + s*a.z, t*a.x*a.z - s*a.y,
                t*a.x*a.y - s*a.z, t*a.y*a.y + c, t*a.y*a.z + s*a.x,
                t*a.x*a.z + s*a.y, t*a.y*a.z - s*a.x, t*a.z*a.z + c);
  }
  float swingOf(float id) {
    if (id < 0.5) return 0.0;
    if (id < 1.5) return uTime * 0.6;
    if (id < 2.5) return uBell * sin(uTime * 11.0);
    if (id < 3.5) return sin(uTime * 1.1 + aMove.y * 2.0) * 0.1 + sin(uTime * 2.9 + aMove.z * 5.0) * 0.035;
    return sin(uTime * 0.9 + aMove.x * 3.0) * 0.06;
  }
`
const MOVE_NORMAL = 'mat3 spin = turnAbout(aAxis.xyz, swingOf(aMove.x)); objectNormal = spin * objectNormal;'
const MOVE_VERTEX = 'transformed = aMove.yzw + spin * (transformed - aMove.yzw); vObj = position; vBrass = aAxis.w;'

const VILLAGE_FRAG = /* glsl */ `
  vec3 wn0 = inverseTransformDirection(normal, viewMatrix);
  float grain = fbm(vObj * vec3(46.0, 8.0, 46.0));
  float fineW = 1.0 - smoothstep(0.003, 0.01, fwidth(vObj.x + vObj.y + vObj.z));
  grain = mix(0.5, grain, fineW);
  float blot = fbm(vObj * 9.0);
  diffuseColor.rgb *= 0.72 + grain * 0.45 + (blot - 0.5) * 0.3;
  normal = bumpNormal(normal, grain + blot * 0.5, 0.006);
  float birch = step(vBrass, -3.5);
  float edge = 0.55 + (fbm(vObj * 17.0) - 0.5) * 0.35;
  // Birch bark: dark lenticels lying round the trunk, grey blotches, green at the foot
  float fleck = smoothstep(0.6, 0.72, vn(vec3(vObj.x * 12.0, vObj.y * 55.0, vObj.z * 12.0))) * fineW;
  diffuseColor.rgb *= 1.0 - birch * (fleck * 0.8 + smoothstep(0.45, 0.7, fbm(vObj * vec3(2.5, 9.0, 2.5))) * 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.12, 0.05), birch * (1.0 - smoothstep(0.0, 1.0, vObj.y)) * 0.5);
  float plain = step(vBrass, -1.5) * step(-3.5, vBrass);
  float ice = step(vBrass, -2.5) * step(-3.5, vBrass);
  float snow = smoothstep(edge, edge + 0.1, wn0.y) * (1.0 - plain);
  normal = normalize(mix(normal, normalize(vNormal), snow * 0.8));
  float brass = plain * (1.0 - step(vBrass, -2.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.87, 0.91, 0.96), snow);
  roughnessFactor = mix(mix(mix(0.8, 0.28, brass), 0.08, ice), 0.85, snow);
  metalnessFactor = brass * 0.85;
  totalEmissiveRadiance += diffuseColor.rgb * 0.11;
  float glint = step(0.996, h31(floor(vObj * 160.0))) * snow * (0.5 + 0.5 * sin(uTime * 2.0 + vObj.x * 90.0));
  totalEmissiveRadiance += vec3(0.5, 0.65, 0.9) * glint;
`

export const bellUniform = { value: 0 }

export function villageMaterial() {
  return extend(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    'village',
    { vertexHead: MOVE_HEAD, normalVertex: MOVE_NORMAL, vertex: MOVE_VERTEX, fragmentHead: 'varying vec3 vObj; varying float vBrass;', fragment: VILLAGE_FRAG },
    { uBell: bellUniform }
  )
}

/** Fronds sway from the foot up (uv.y runs 0 at the root to 1 at the tip) */
const SWAY = /* glsl */ `
  float tipK = uv.y * uv.y;
  transformed.x += sin(uTime * 0.8 + position.x * 3.0 + position.z * 2.0) * 0.014 * tipK;
  transformed.z += cos(uTime * 0.7 + position.z * 3.0 + position.x * 2.0) * 0.012 * tipK;
  vTip = uv.y;
`

const FERN_FRAG = /* glsl */ `
  float rime = smoothstep(0.5, 1.0, vTip) * 0.3 + fbm(vec3(vTip * 8.0, gl_FragCoord.x * 0.02, gl_FragCoord.y * 0.02)) * 0.08;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.68, 0.75), rime * 0.6);
  roughnessFactor = 0.8;
`

export function fernMaterial() {
  return extend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), 'fern', {
    vertexHead: 'varying float vTip;',
    vertex: SWAY,
    fragmentHead: 'varying float vTip;',
    fragment: FERN_FRAG,
  })
}

/** The clear glaze over the ferns: the same fronds, a hair larger, almost not there but for what it catches */
export function frostMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: '#9fc4e0', roughness: 0.4, metalness: 0, transparent: true, opacity: 0.13, side: THREE.FrontSide, depthWrite: false })
  material.polygonOffset = true
  material.polygonOffsetFactor = -1
  return extend(material, 'frost', {
    vertexHead: 'varying float vTip;',
    vertex: `${SWAY}\ntransformed += objectNormal * 0.0035;`,
    fragmentHead: 'varying float vTip;',
  })
}
