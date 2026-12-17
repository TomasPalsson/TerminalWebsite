import * as THREE from 'three'
import { seededRandom } from '../../random'
import { worldUniforms } from '../worldUniforms'
import { FOG_PARS, FOG_VERT, NOISE, fireUniforms, glowing } from './campfireShaders'

export const SMOKE_PUFFS = 28
export const STEAM_PUFFS = 14

/** Instanced soft quads, one per puff of smoke or steam; where each one is comes from the clock in the shader */
export function smokeGeometry(): THREE.BufferGeometry {
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const random = seededRandom(9)
  const total = SMOKE_PUFFS + STEAM_PUFFS
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(total * 4).map(() => random()), 4))
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(total).map((_, i) => (i < SMOKE_PUFFS ? 0 : 1)), 1))
  g.instanceCount = total
  return g
}

const VERT = /* glsl */ `
  attribute vec4 aSeed;
  attribute float aKind;
  uniform float uTime;
  uniform float uFlare;
  uniform float uSteam;
  uniform vec2 uWind;
  uniform vec3 uSpout;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  varying float vSeed;
  varying float vKind;
  varying float vHigh;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vSeed = aSeed.x;
    vKind = aKind;
    float steam = step(0.5, aKind);
    float life = mix(7.5 + aSeed.x * 3.0, 1.5 + aSeed.x * 0.9, steam);
    float t = mod(uTime + aSeed.y * life * 5.0, life);
    float k = t / life;
    vec3 c = mix(vec3(0.05 * sin(aSeed.z * 40.0), 1.25, 0.05 * cos(aSeed.w * 40.0)), uSpout, steam);
    // A thread that climbs, thickens, leans with the wind and wanders as it cools
    c.y += mix(0.6 * t + 0.035 * t * t, 0.8 * t - 0.2 * t * t, steam);
    c.xz += uWind * mix(0.55, 0.3, steam) * t * (0.4 + k);
    float wander = k * mix(0.55, 0.12, steam);
    c.x += sin(t * 0.8 + aSeed.z * 20.0) * wander * 0.6;
    c.z += cos(t * 0.65 + aSeed.w * 20.0) * wander * 0.6;
    float size = mix(0.14 + 1.1 * pow(k, 0.75), 0.07 + 0.4 * k, steam);
    float smokeA = smoothstep(0.0, 0.1, k) * pow(1.0 - k, 1.7) * 0.5 * (1.0 + 0.6 * uFlare);
    float steamA = smoothstep(0.0, 0.15, k) * pow(1.0 - k, 1.2) * 0.55 * step(aSeed.z, uSteam) * uSteam;
    vAlpha = mix(smokeA, steamA, steam);
    vWarm = (1.0 - steam) * exp(-k * 5.0);
    vHigh = k;
    vec4 mv = viewMatrix * modelMatrix * vec4(c, 1.0);
    float ang = aSeed.w * 6.28 + t * 0.15;
    vec2 q = position.xy * size;
    mv.xy += vec2(cos(ang) * q.x - sin(ang) * q.y, sin(ang) * q.x + cos(ang) * q.y);
    gl_Position = projectionMatrix * mv;
    ${FOG_VERT}
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uAuroraTint;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  varying float vSeed;
  varying float vKind;
  varying float vHigh;
  ${NOISE}
  ${FOG_PARS}
  void main() {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float soft = pow(max(0.0, 1.0 - d), 1.4);
    float cloud = fbm(q * 4.5 + vSeed * 20.0 + uTime * 0.04);
    float a = soft * (0.35 + 1.0 * cloud) * vAlpha * (1.0 - fogAmount());
    // Lit orange from below near the flames, moon and aurora higher up
    vec3 cool = vec3(0.12, 0.14, 0.18) + uAuroraTint * 0.35 * vHigh;
    vec3 col = mix(cool, vec3(0.6, 0.24, 0.07), vWarm);
    col = mix(col, vec3(0.7, 0.74, 0.8), vKind * 0.85);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Smoke and steam: ordinary blending, since smoke darkens as much as it lightens */
export const smokeMaterial = () =>
  glowing({
    vertexShader: VERT,
    fragmentShader: FRAG,
    blend: 'normal',
    uniforms: {
      uFlare: fireUniforms.uFlare,
      uSteam: fireUniforms.uSteam,
      uWind: fireUniforms.uWind,
      uSpout: fireUniforms.uSpout,
      uAuroraTint: worldUniforms.uAuroraTint,
    },
  })
