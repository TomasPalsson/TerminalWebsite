import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { WIND } from './campfireMath'
import { APEX, SPOUT } from './campfireProps'
import { dress, type Dressing } from './dressLook'

/** Shared by every shader of the fire; one place writes them each frame (see Campfire) */
export const fireUniforms = {
  /** 0 calm … 1 just fed: taller, brighter, more sparks */
  uFlare: { value: 0 },
  /** Brightness with its flicker, about 1 */
  uHeat: { value: 1 },
  /** How hard the kettle steams, 0..1 */
  uSteam: { value: 0.3 },
  uBurstAt: { value: -1e3 },
  uLogAt: { value: 1e9 },
  /** Pixels of height per metre at one metre away, for point sizes */
  uRes: { value: 800 },
  uWind: { value: new THREE.Vector2(WIND[0], WIND[1]) },
  uSpout: { value: new THREE.Vector3(...SPOUT) },
}

export const NOISE = /* glsl */ `
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
`

/** Fog in the scene's own terms, so nothing glows through distance */
export const FOG_PARS = /* glsl */ `
  #include <fog_pars_fragment>
  float fogAmount() {
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        return 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        return smoothstep(fogNear, fogFar, vFogDepth);
      #endif
    #else
      return 0.0;
    #endif
  }
`
export const FOG_VERT = /* glsl */ `
  vec4 mvPosition = mv;
  #include <fog_vertex>
`
export const FINISH = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`

type Params = { vertexShader: string; fragmentShader: string; uniforms?: Record<string, THREE.IUniform>; blend?: 'add' | 'screen' | 'normal'; fog?: boolean; sides?: THREE.Side }

/** Screen blending: overlapping light brightens but stays the colour it is, instead of burning out to white */
const SCREEN = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendEquation: THREE.AddEquation } as const
const BLENDS = { add: { blending: THREE.AdditiveBlending }, screen: SCREEN, normal: { blending: THREE.NormalBlending } } as const

/** A shader material that knows the clock and the fog, drawn without writing depth */
function glowing({ vertexShader, fragmentShader, uniforms = {}, blend = 'add', fog = true, sides = THREE.FrontSide }: Params): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: worldUniforms.uTime, ...uniforms },
    fog,
    transparent: true,
    depthWrite: false,
    side: sides,
    // One pass even when double sided: nothing here needs its back drawn first
    forceSinglePass: true,
    ...BLENDS[blend],
  })
}

export { glowing }

/**
 * Warms what the fire's light reaches: stones, logs, wool and the snow banked on them. The kettle and chain swing gently.
 * What each thing is made of is laid on by dressLook.ts; within the fire's reach the snow and rime have thawed off.
 */
export function heatedMaterial(fireAt: THREE.Vector3, dressing: Pick<Dressing, 'scans' | 'props'>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHeat = fireUniforms.uHeat
    shader.uniforms.uSteam = fireUniforms.uSteam
    shader.uniforms.uTime = worldUniforms.uTime
    shader.uniforms.uAuroraTint = worldUniforms.uAuroraTint
    shader.uniforms.uFireAt = { value: fireAt }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;\nvarying vec3 vWorldN;\nuniform float uTime;\nuniform float uSteam;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // Whatever hangs from the tripod swings from its top, and rattles while the kettle whistles
        float below = ${APEX[1].toFixed(2)} - position.y;
        float hangs = step(length(position.xz - vec2(${APEX[0].toFixed(2)}, 0.0)), 0.42) * step(position.y, 1.9) * step(0.7, position.y);
        float swing = 0.03 * sin(uTime * 0.8) + 0.012 * sin(uTime * 2.1 + 1.3) + (uSteam - 0.3) * 0.02 * sin(uTime * 38.0);
        transformed.x += hangs * below * swing;
        transformed.z += hangs * below * swing * 0.6 * cos(uTime * 0.6);
        vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldN = normalize(mat3(modelMatrix) * normal);`
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldP;\nvarying vec3 vWorldN;\nuniform vec3 uFireAt;\nuniform float uHeat;\nuniform vec3 uAuroraTint;')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        // The fire's own light on whatever faces it, on top of the lamp it lends
        vec3 toFire = uFireAt - vWorldP;
        float away = max(length(toFire), 0.05);
        float facing = smoothstep(-0.25, 0.8, dot(normalize(vWorldN), toFire / away));
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, 0.8, 0.4) * uHeat * facing / (1.0 + away * away * 0.6) * 0.52;`
      )
      .replace(
        '#include <lights_fragment_end>',
        /* glsl */ `#include <lights_fragment_end>
        // The curtains overhead tint everything that looks up, as they tint the snow
        reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(uAuroraTint, vec3(dot(uAuroraTint, vec3(0.34))), 0.5) * (0.35 + 0.65 * normalize(vWorldN).y) * 0.17;`
      )
  }
  return dress(material, { ...dressing, tint: [0.42, 0.41, 0.42], foot: fireAt.y - 0.4, snow: 0.9, rime: 0.5, thaw: { at: fireAt, reach: 3.1 }, key: 'campfire' })
}
