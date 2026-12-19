import * as THREE from 'three'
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

export const hallMaterial = () => shader(HALL_VERT, HALL_FRAG, { uDrop: DROP_UNIFORM })
export const rockMaterial = () => shader(ROCK_VERT, ROCK_FRAG, {}, { vertexColors: true })
export const iceMaterial = () => shader(ICE_VERT, ICE_FRAG, {}, { side: THREE.DoubleSide })
/** `frost` and `bumps`: the CrystalPack's base colour and normal pictures */
export const crystalMaterial = (frost: THREE.Texture | null, bumps: THREE.Texture | null) =>
  shader(CRYSTAL_VERT, CRYSTAL_FRAG, { uFrost: { value: frost }, uBumps: { value: bumps } }, { side: THREE.DoubleSide })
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

/** Basalt that wears the broken tops of its pipes (`aBreak`) and carries snow on every face that looks up */
export function basaltMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.82, metalness: 0.02 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBreak;\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y += aBreak / length(instanceMatrix[1].xyz);
        vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nuniform vec3 uAuroraTint;\n${SNOW_FBM}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 wn2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float rimk = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.0);
        totalEmissiveRadiance += (vec3(0.012, 0.024, 0.04) * (0.5 + 0.5 * wn2.y) + (vec3(0.03, 0.07, 0.12) + uAuroraTint * 0.05) * rimk) * (0.7 + 0.6 * vn3(vWP * 0.7));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        float lumps = vn3(vWP * 2.6) * 0.5 + vn3(vWP * 7.0) * 0.25;
        float snow = smoothstep(0.52, 0.8, wn.y + (lumps - 0.37) * 0.7);
        float grain = 0.65 + 0.7 * vn3(vec3(vWP.x * 0.9, vWP.y * 0.35, vWP.z * 0.9));
        float rime = smoothstep(2.0, 0.0, vWP.y - ${FLOOR.toFixed(2)} + 2.4) * 0.5 * vn3(vWP * 1.9);
        diffuseColor.rgb = mix(diffuseColor.rgb * grain, vec3(0.86, 0.91, 0.97), clamp(snow + rime * 0.4, 0.0, 1.0));
        roughnessFactor = mix(roughnessFactor, 0.9, snow);`)
  }
  return m
}

export const snowMaterial = () => new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.85 })
