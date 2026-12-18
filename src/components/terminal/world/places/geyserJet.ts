import * as THREE from 'three'
import { seededRandom } from '../../random'
import { WIND } from '../heath'
import type { Quality } from '../../quality'
import { worldUniforms } from '../worldUniforms'
import { G, JET, TALLEST, type Burst } from './geyserCycle'
import { POOL, WATER } from './geyserLayout'
import { fogUniforms } from './springWater'

/**
 * Everything of the geyser that is in the air, as one cloud of puffs that each work out where they are from the
 * time: water thrown up the column and falling back as spray, the steam that comes off it and leans away on the
 * wind for a quarter of a minute, and the wisp that stands over the pool between eruptions. Nothing is uploaded
 * while they fly: a burst is two numbers, when and how strong.
 */

/** Of every eight puffs three are water, three are a burst's steam and two are the pool's own */
const KINDS = [0, 1, 2, 0, 1, 0, 2, 1]
/** How many puffs a graphics card of each kind is given. The first of them are a fair share of all three. */
export const PUFFS: Record<Quality, number> = { high: 170, medium: 140, low: 85, minimal: 50 }
/** How hard the wind carries steam, metres a second */
const BLOW = 1.5

export function jetGeometry(count = PUFFS.high): THREE.InstancedBufferGeometry {
  const random = seededRandom(909)
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const [seed, kind] = [new Float32Array(count * 4), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    // Each kind is dealt its launch moments evenly, so that a thinned cloud has no holes in time
    const turn = (Math.floor(i / KINDS.length) * 0.618 + random() * 0.1) % 1
    seed.set([turn, random(), random(), random()], i * 4)
    kind[i] = KINDS[i % KINDS.length]
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
  g.instanceCount = count
  // The column, and the steam as far as the wind takes it before it is gone
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(WIND[0] * 8, 9, WIND[1] * 8), 26)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aSeed;
  attribute float aKind;
  uniform float uTime, uFew;
  uniform vec2 uBurst[2];
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vAlpha, vSeed, vWater;
  varying vec3 vCol;
  const float G = ${G.toFixed(2)};

  void main() {
    float r0 = aSeed.x, r1 = aSeed.y, r2 = aSeed.z, r3 = aSeed.w;
    vec2 burst = r3 < 0.5 ? uBurst[0] : uBurst[1];
    float since = uTime - burst.x;
    float v0 = sqrt(2.0 * G * ${TALLEST.toFixed(1)} * max(burst.y, 0.01));
    vec2 gust = uWind * (0.8 + 0.4 * sin(uTime * 0.13)) + 0.25 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
    float a = r2 * 6.2832;
    vec2 ring = vec2(cos(a), sin(a));
    vec3 c = vec3(0.0);
    float size = 0.0, alpha = 0.0, tall = 1.0, turn = 0.0;
    vWater = 0.0;
    if (aKind < 0.5) {
      // Water: thrown up the pipe one parcel after another, spreading as it slows, and falling back as spray
      float sent = r0 * ${JET.toFixed(2)};
      float t = since - sent;
      float v = v0 * (1.0 - 0.45 * (sent * sent) / ${(JET * JET).toFixed(3)}) * (0.8 + 0.2 * r1);
      float up = v * t - 0.5 * G * t * t;
      float apex = v / G;
      float wide = fract(r1 * 7.3);
      c = vec3(0.0, ${WATER.toFixed(2)} + up, 0.0);
      c.xz = ring * (0.1 + (0.25 + 1.5 * wide * wide) * t * 0.42) + gust * t * t * 0.2;
      float alive = step(0.0, t) * step(-0.4, up) * step(0.02, burst.y);
      size = (1.1 + 1.4 * smoothstep(0.0, apex * 1.2, t)) * (0.7 + 0.6 * fract(r1 * 3.1));
      tall = 1.0 + 2.4 * smoothstep(0.1, 0.9, abs(v - G * t) / v0);
      alpha = alive * mix(0.95, 0.4, smoothstep(0.0, 2.0 * apex, t));
      vCol = mix(vec3(0.42, 0.86, 0.9), vec3(0.8, 0.9, 1.0), smoothstep(0.0, 0.7, t));
      vWater = 1.0;
    } else if (aKind < 1.5) {
      // Steam off the column: born up and down it while it stands, then carried off and thinned by the wind
      float born = r0 * 3.2;
      float t = since - born;
      float life = 9.0 + 8.0 * r1;
      float k = clamp(t / life, 0.0, 1.0);
      float h0 = ${TALLEST.toFixed(1)} * burst.y * fract(r1 * 5.7) * smoothstep(-0.3, 1.2, born);
      c = vec3(0.0, ${WATER.toFixed(2)} + h0 + 3.4 * (1.0 - exp(-t * 0.35)), 0.0);
      c.xz = ring * (0.5 * fract(r1 * 9.1) + t * 0.25) + gust * t * (0.55 + 0.05 * h0);
      size = (2.2 + 5.0 * sqrt(k)) * (0.75 + 0.5 * r2);
      alpha = step(0.0, t) * smoothstep(0.0, 0.5, t) * pow(1.0 - k, 1.3) * 0.5 * step(0.02, burst.y);
      turn = a + uTime * 0.06 * (r1 - 0.5);
      vCol = vec3(0.5, 0.62, 0.8);
    } else {
      // The wisp over the pool, there all the time
      float life = fract(uTime * (0.05 + 0.04 * r0) + r1);
      float out_ = sqrt(fract(r3 * 13.7)) * ${(POOL.r * 0.75).toFixed(2)};
      c = vec3(0.0, ${WATER.toFixed(2)} + 0.1 + life * 5.5, 0.0);
      c.xz = ring * out_ + gust * life * life * 5.0 + 0.15 * life * vec2(sin(uTime * 0.4 + r1 * 30.0), cos(uTime * 0.33 + r1 * 20.0));
      size = (1.5 + 3.0 * life) * (0.7 + 0.6 * r2);
      alpha = pow(1.0 - life, 1.2) * smoothstep(0.0, 0.1, life) * 0.26;
      turn = a + uTime * 0.05 * (r1 - 0.5);
      vCol = mix(vec3(0.3, 0.6, 0.66), vec3(0.45, 0.56, 0.76), smoothstep(0.0, 0.35, life));
    }
    vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
    // Never solid in the lens; and where there are fewer puffs each is a little more
    alpha *= smoothstep(0.7, 2.6, -mvPosition.z) * (1.0 + 0.35 * uFew);
    size *= alpha > 0.004 ? 1.0 + 0.15 * uFew : 0.0;
    float s = sin(turn), k = cos(turn);
    vec2 corner = mat2(k, -s, s, k) * position.xy * size;
    corner.y *= tall;
    mvPosition.xy += corner;
    vAlpha = alpha;
    vUv = uv;
    vSeed = r1 * 40.0;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uTint;
  varying vec2 vUv;
  varying float vAlpha, vSeed, vWater;
  varying vec3 vCol;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    // A soft, lumpy cloud rather than a disc; water is lumpier, torn into drops at its edge
    float lump = 0.5 + 0.25 * sin(p.x * 3.3 + vSeed) + 0.25 * sin(p.y * 4.1 - vSeed * 1.3 + p.x * 2.0);
    float torn = vWater * (0.5 + 0.5 * sin(p.x * 11.0 + vSeed * 3.0) * sin(p.y * 9.0 - vSeed));
    float d = length(p) * (1.22 - 0.2 * lump + 0.12 * torn);
    float soft = smoothstep(1.0, 0.0, d);
    float a = mix(soft * soft, soft, vWater * 0.5) * vAlpha;
    if (a < 0.004) discard;
    // Lit by the moon from one side and by the curtains from above
    vec3 col = (vCol + uTint * 0.3) * (0.7 + 0.4 * lump + 0.25 * p.y * (1.0 - vWater));
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export type Jet = { material: THREE.ShaderMaterial; bursts: THREE.Vector2[]; few: { value: number } }

/** The cloud's material. `bursts` are the two eruptions it can draw at once: write a new one over the older. */
export function jetMaterial(): Jet {
  const bursts = [new THREE.Vector2(-1e4, 0), new THREE.Vector2(-1e4, 0)]
  const few = { value: 0 }
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, uBurst: { value: bursts }, uWind: { value: new THREE.Vector2(WIND[0] * BLOW, WIND[1] * BLOW) }, uFew: few, ...fogUniforms() }
  return { material: new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true }), bursts, few }
}

/** Gives the cloud a burst to draw, in the place of the older of its two */
export function launch(jet: Jet, burst: Burst, nth: number): void {
  jet.bursts[nth % 2].set(burst.at, burst.power)
}

/** Draws as many puffs as this kind of graphics card is given, each a little more where they are few */
export function thin(cloud: THREE.InstancedBufferGeometry, jet: Jet, quality: Quality): void {
  cloud.instanceCount = Math.min(PUFFS[quality], cloud.attributes.aKind.count)
  jet.few.value = quality === 'low' || quality === 'minimal' ? 1 : 0
}
