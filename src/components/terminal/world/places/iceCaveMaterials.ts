import * as THREE from 'three'
import { SCAN_PARS, type Scans } from '../scans'
import { worldUniforms } from '../worldUniforms'
import { CRYSTAL_ARRAYS } from './iceCaveGlsl'
import { CRYSTALS, DROPS, FLOOR, LAMP_AT } from './iceCaveLayout'
import { CRYSTAL_FRAG, CRYSTAL_VERT } from './iceCaveShaderCrystal'
import { HALL_FRAG, HALL_VERT, ROCK_FRAG, ROCK_VERT } from './iceCaveShaderHall'
import { ICE_FRAG, ICE_VERT, POINTS_FRAG, POINTS_VERT } from './iceCaveShaderWater'

/** Uniforms every cave material hands round; the objects are shared so a change reaches them all */
export const SHARED = {
  uTime: worldUniforms.uTime,
  uAuroraTint: worldUniforms.uAuroraTint,
  uHit: CRYSTAL_ARRAYS.uHit,
  uBlazeAt: CRYSTAL_ARRAYS.uBlazeAt,
  uCol: { value: CRYSTALS.map((c) => new THREE.Color(c.color).convertSRGBToLinear()) },
  uCry: { value: CRYSTALS.map((c) => new THREE.Vector4(c.x, FLOOR + c.h * 0.55, c.z, c.h / 2)) },
  uLamp: { value: new THREE.Vector3(...LAMP_AT) },
}

const DROP_UNIFORM = { value: DROPS.map((d) => new THREE.Vector4(d.x, d.z, d.period, d.offset)) }
export const POINT_SCALE = { value: 900 }

const shader = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...SHARED, ...uniforms }, ...extra })

/** The photographed rock and snow every stony thing here is laid over with */
const scanned = (scans: Scans) => ({ uScanRock: { value: scans.rock }, uScanSnow: { value: scans.snow } })

/** `low` is for a device that has to be spared: the ice without its bubble trails and frost grain, the rock scanned at one size */
export const hallMaterial = (scans: Scans, low = false) =>
  shader(HALL_VERT, HALL_FRAG, { uDrop: DROP_UNIFORM, ...scanned(scans) }, low ? { defines: { CAVE_LOW: '' } } : {})
/** `rocks` is the scanned stones' own picture (stoneSurface's `rockPictures`) */
export const rockMaterial = (scans: Scans, rocks: THREE.Texture) => shader(ROCK_VERT, ROCK_FRAG, { ...scanned(scans), uRocks: { value: rocks } }, { vertexColors: true })
export const iceMaterial = () => shader(ICE_VERT, ICE_FRAG, {}, { side: THREE.DoubleSide })
export const crystalMaterial = () => shader(CRYSTAL_VERT, CRYSTAL_FRAG, {}, { side: THREE.DoubleSide })
export const sparkMaterial = () =>
  shader(POINTS_VERT, POINTS_FRAG, { uDrop: DROP_UNIFORM, uScale: POINT_SCALE }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })

const SNOW_FBM = /* glsl */ `
  float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h13(i), h13(i + vec3(1, 0, 0)), f.x), mix(h13(i + vec3(0, 1, 0)), h13(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h13(i + vec3(0, 0, 1)), h13(i + vec3(1, 0, 1)), f.x), mix(h13(i + vec3(0, 1, 1)), h13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
`

/**
 * Basalt that wears the broken tops of its pipes (`aBreak`) and carries snow on every face that looks up. Its faces
 * are photographed rock, laid on from three sides; each pipe is cracked across here and there, and lichen has taken
 * to the weather side.
 */
export function basaltMaterial(scans: Scans): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0.02 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAuroraTint: worldUniforms.uAuroraTint, uScanRock: { value: scans.rock } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBreak;\nvarying vec3 vWP;\nvarying float vPipe;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += aBreak / length(instanceMatrix[1].xyz);
        vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vPipe = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].z * 3.17);`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nvarying float vPipe;\nuniform vec3 uAuroraTint;\nuniform sampler2D uScanRock;\n${SNOW_FBM}\n${SCAN_PARS}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 wn2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float rimk = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
        totalEmissiveRadiance += (vec3(0.012, 0.024, 0.04) * (0.5 + 0.5 * wn2.y) + (vec3(0.03, 0.07, 0.12) + uAuroraTint * 0.05) * rimk) * (0.7 + 0.6 * vn3(vWP * 0.7));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 wdx = dFdx(vWP), wdy = dFdy(vWP), wside = scanSides(wn);
        vec4 seen = scanFrom(uScanRock, vWP / 2.4, wside, wdx / 2.4, wdy / 2.4) + scanFrom(uScanRock, vWP / 0.6 + 0.37, wside, wdx / 0.6, wdy / 0.6) * 0.6;
        float lumps = vn3(vWP * 2.6) * 0.5 + vn3(vWP * 7.0) * 0.25;
        float snow = smoothstep(0.52, 0.8, wn.y + (lumps - 0.37) * 0.7);
        float grain = 0.65 + 0.7 * vn3(vec3(vWP.x * 0.9, vWP.y * 0.35, vWP.z * 0.9));
        float joint = smoothstep(0.035, 0.0, abs(fract(vWP.y * 0.7 + vPipe * 5.0) - 0.5) - 0.465) * step(0.35, fract(vPipe * 9.0 + floor(vWP.y * 0.7 + vPipe * 5.0) * 0.37));
        float lichen = smoothstep(0.62, 0.7, vn3(vWP * 5.0 + 3.0) * 0.7 + vn3(vWP * 17.0) * 0.3 + seen.w * 0.1) * smoothstep(-0.2, 0.4, -wn.x);
        float rime = smoothstep(2.0, 0.0, vWP.y - ${FLOOR.toFixed(2)} + 2.4) * 0.5 * vn3(vWP * 1.9);
        vec3 stone = diffuseColor.rgb * grain * max(0.3, 1.0 + seen.w * 1.2) * (1.0 - 0.7 * joint);
        stone = mix(stone, vec3(0.2, 0.22, 0.17) * (0.7 + 0.5 * grain), lichen * 0.5);
        diffuseColor.rgb = mix(stone, vec3(0.86, 0.91, 0.97), clamp(snow + rime * 0.4, 0.0, 1.0));
        float nearK = 1.0 / (1.0 + length(vViewPosition) * 0.04);
        normal = normalize((viewMatrix * vec4(normalize(wn + (seen.xyz * 1.2 + vec3(0.0, joint * 0.6, 0.0)) * nearK * (1.0 - snow)), 0.0)).xyz);
        roughnessFactor = mix(roughnessFactor - 0.15 * clamp(seen.w, 0.0, 1.0), 0.9, snow);`)
  }
  m.userData.scanned = true
  return m
}

export const snowMaterial = () => new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.85 })
