import * as THREE from 'three'
import type { Quality } from '../../quality'
import { seededRandom } from '../../random'
import { WIND } from '../heath'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'
import { FALL, G, POOL, TOP, WATER } from './fossLayout'
import { fogUniforms } from './springWater'

/**
 * What of the fall is in the air. Mist, thrown out over the pool where the water strikes, that rolls, rises and
 * drifts off down the wind, silver where the moon is behind it and green or pink with the curtains overhead; single
 * drops that leap up, catch the moon and are gone; and clumps of water that come down with the fall itself and
 * give it a body, each breaking up as it gathers speed. One cloud of puffs that each work out where they are from
 * the time; a graphics card that has to be spared draws fewer of them, and the thriftiest only mist.
 */

export const [MIST, DROP, CLUMP] = [0, 1, 2]
/** After the first puffs, which are all mist, they come in this order */
const KINDS = [MIST, CLUMP, DROP]
const ALL_MIST = 14
/** How many puffs each kind of graphics card is given */
export const PUFFS: Record<Quality, number> = { high: 96, medium: 70, low: 30, minimal: ALL_MIST }
/** From here the mist thins out with distance, and here it is gone: the white of the water is what is seen from further */
export const FAR = { from: 95, to: 120 } as const

/** The cloud, in a frame whose origin is where the fall strikes the pool */
export function mistGeometry(count = PUFFS.high): THREE.InstancedBufferGeometry {
  const random = seededRandom(303)
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const [seed, kind] = [new Float32Array(count * 4), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    seed.set([random(), random(), random(), random()], i * 4)
    kind[i] = i < ALL_MIST ? MIST : KINDS[i % KINDS.length]
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
  g.instanceCount = count
  // From the lip down to the pool, and the mist as far as the wind takes it before it is gone
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(WIND[0] * 3, 3.5, WIND[1] * 3), 10.5)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aSeed;
  attribute float aKind;
  uniform float uTime, uBlow;
  uniform vec2 uWind;
  varying vec2 vUv, vMoon;
  varying float vAlpha, vSeed, vKind, vBehind;
  const float FALL = ${FALL.toFixed(3)};

  void main() {
    float r0 = aSeed.x, r1 = aSeed.y, r2 = aSeed.z, r3 = aSeed.w;
    float a = r2 * 6.2832;
    vec2 ring = vec2(cos(a), sin(a));
    vec3 c;
    float size, alpha, tall = 1.0;
    vKind = aKind;
    if (aKind < 0.5) {
      float life = fract(uTime * (0.055 + 0.04 * r0) + r1);
      vec2 gust = uWind * uBlow * (0.8 + 0.4 * sin(uTime * 0.13)) + 0.2 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
      c = vec3(ring.x * 1.3 * r3, 0.2 + life * (1.4 + 3.6 * r3) + 0.5 * life * life, ring.y * 0.8 * r3);
      // Thrown outwards over the pool first, then taken by the wind
      c.xz += vec2(0.0, -1.0) * 1.8 * sqrt(life) + ring * life * 1.1 + gust * life * life * 4.5;
      size = (1.4 + 3.3 * life) * (0.7 + 0.6 * r0);
      alpha = pow(1.0 - life, 1.2) * smoothstep(0.0, 0.15, life) * 0.16;
    } else if (aKind < 1.5) {
      float life = fract(uTime * (0.8 + 0.5 * r0) + r1);
      float t = life * 0.95;
      vec3 v = vec3(ring.x * (0.5 + 1.8 * r3), 2.4 + 2.8 * r0, ring.y * (0.5 + 1.8 * r3) - 0.8);
      c = v * t + vec3(0.0, 0.15 - 4.9 * t * t, 0.0);
      size = 0.05 + 0.06 * r3;
      // Each turns in the moonlight as it flies, and is seen only while it faces it
      alpha = step(0.0, c.y) * (0.35 + 0.65 * step(0.55, fract(r1 * 7.0 + uTime * (5.0 + 6.0 * r3))));
    } else {
      // A clump of the fall itself: it leaves the lip with the rest, and is torn wider and thinner all the way down
      float t = fract(uTime / FALL * (0.92 + 0.16 * r0) + r1) * FALL;
      float across = (r2 * 2.0 - 1.0) * ${(WATER.half * 0.8).toFixed(2)};
      c = vec3(across * (1.0 + 0.16 * t), ${(TOP - POOL.y).toFixed(2)} - ${(0.5 * G).toFixed(2)} * t * t, ${(WATER.out * FALL).toFixed(3)} - ${WATER.out.toFixed(2)} * t - (0.05 + 0.3 * r3) * (0.6 + 1.2 * t));
      c.xz += uWind * (uBlow - 0.6) * 0.2 * t * t;
      size = (0.35 + 0.55 * t) * (0.7 + 0.6 * r3);
      tall = 1.0 + 1.5 * t;
      alpha = smoothstep(0.03, 0.3, t) * mix(0.5, 0.22, t / FALL) * smoothstep(FALL, FALL - 0.12, t);
    }
    vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
    alpha *= smoothstep(0.5, 2.2, -mvPosition.z) * smoothstep(${FAR.to.toFixed(1)}, ${FAR.from.toFixed(1)}, -mvPosition.z);
    mvPosition.xy += position.xy * size * vec2(1.0, tall);
    vAlpha = alpha;
    vUv = uv;
    vSeed = r1 * 40.0;
    vec3 moon = (viewMatrix * vec4(${MOON.toArray().map((v) => v.toFixed(4)).join(', ')}, 0.0)).xyz;
    vMoon = moon.xy;
    // How nearly the moon stands behind the puff: then it shines through
    vBehind = max(-moon.z, 0.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uTint;
  uniform float uActivity;
  varying vec2 vUv, vMoon;
  varying float vAlpha, vSeed, vKind, vBehind;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float drop = step(0.5, vKind) * step(vKind, 1.5), clump = step(1.5, vKind);
    float lump = 0.5 + 0.25 * sin(p.x * 3.3 + vSeed) + 0.25 * sin(p.y * 4.1 - vSeed * 1.3 + p.x * 2.0);
    // A clump is ragged and comes apart in strings; a drop is a point
    float ragged = clump * (0.5 + 0.5 * sin(p.x * 9.0 + vSeed * 3.0) * sin(p.y * 5.0 - vSeed));
    float d = length(p) * mix(1.22 - 0.2 * lump + 0.25 * ragged, 1.0, drop);
    float soft = smoothstep(1.0, 0.0, d);
    float a = mix(soft * soft * soft, soft, max(drop, clump * 0.6)) * vAlpha;
    if (a < 0.004) discard;
    // Lit from the moon's side, silver-edged when the moon is behind, and tinted by whatever the sky is doing
    float lit = 0.72 + 0.3 * dot(p, normalize(vMoon + 1e-4)) + 0.55 * pow(vBehind, 3.0) * (1.0 - soft);
    vec3 mist = (vec3(0.44, 0.56, 0.74) * lit + uTint * (0.08 + 0.3 * uActivity)) * (0.75 + 0.35 * lump);
    vec3 water = (vec3(0.6, 0.76, 0.93) + uTint * 0.25) * (0.75 + 0.4 * lump);
    vec3 col = mix(mix(mist, water, clump), vec3(0.95, 1.0, 1.1), drop);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export function mistMaterial(): THREE.ShaderMaterial {
  const uniforms = {
    uTime: worldUniforms.uTime,
    uTint: worldUniforms.uAuroraTint,
    uActivity: worldUniforms.uActivity,
    uBlow: worldUniforms.uWind,
    uWind: { value: new THREE.Vector2(WIND[0], WIND[1]) },
    ...fogUniforms(),
  }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true })
}

/** Draws as many puffs as this kind of graphics card is given */
export function thin(cloud: THREE.InstancedBufferGeometry, quality: Quality): void {
  cloud.instanceCount = Math.min(PUFFS[quality], cloud.attributes.aKind.count)
}
