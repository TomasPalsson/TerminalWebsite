import * as THREE from 'three'
import type { Quality } from '../../quality'
import { seededRandom } from '../../random'
import { WIND } from '../heath'
import { worldUniforms } from '../worldUniforms'
import { fogUniforms } from './springWater'

/**
 * What the fall throws up where it strikes: slow mist that rolls out over the pool, rises and leans away on the
 * wind, and among it single drops that leap up, catch the moon and are gone. One cloud of puffs that each work
 * out where they are from the time; a graphics card that has to be spared draws fewer of them, and no drops.
 */

/** Of every three puffs two are mist and one is a drop */
const KINDS = [0, 0, 1]
/** How many puffs each kind of graphics card is given */
export const PUFFS: Record<Quality, number> = { high: 78, medium: 60, low: 30, minimal: 14 }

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
    // The last third of the list is all mist, so the thinnest cloud is not half drops
    kind[i] = i < 16 ? 0 : KINDS[i % KINDS.length]
  }
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
  g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 1))
  g.instanceCount = count
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(WIND[0] * 2.5, 2.5, WIND[1] * 2.5 - 1), 8.5)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aSeed;
  attribute float aKind;
  uniform float uTime;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vAlpha, vSeed, vDrop;

  void main() {
    float r0 = aSeed.x, r1 = aSeed.y, r2 = aSeed.z, r3 = aSeed.w;
    float a = r2 * 6.2832;
    vec2 ring = vec2(cos(a), sin(a));
    vec3 c;
    float size, alpha;
    vDrop = aKind;
    if (aKind < 0.5) {
      float life = fract(uTime * (0.07 + 0.05 * r0) + r1);
      vec2 gust = uWind * (0.8 + 0.4 * sin(uTime * 0.13)) + 0.2 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
      c = vec3(ring.x * 1.3 * r3, 0.2 + life * (1.6 + 3.2 * r3), ring.y * 0.8 * r3);
      // Thrown outwards over the pool first, then taken by the wind
      c.xz += vec2(0.0, -1.0) * 1.8 * sqrt(life) + ring * life * 0.9 + gust * life * life * 4.0;
      size = (1.3 + 2.9 * life) * (0.7 + 0.6 * r0);
      alpha = pow(1.0 - life, 1.2) * smoothstep(0.0, 0.15, life) * 0.2;
    } else {
      float life = fract(uTime * (0.8 + 0.5 * r0) + r1);
      float t = life * 0.95;
      vec3 v = vec3(ring.x * (0.5 + 1.6 * r3), 2.4 + 2.6 * r0, ring.y * (0.5 + 1.6 * r3) - 0.8);
      c = v * t + vec3(0.0, 0.15 - 4.9 * t * t, 0.0);
      size = 0.05 + 0.06 * r3;
      // Each turns in the moonlight as it flies, and is seen only while it faces it
      alpha = step(0.0, c.y) * (0.35 + 0.65 * step(0.55, fract(r1 * 7.0 + uTime * (5.0 + 6.0 * r3))));
    }
    vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
    alpha *= smoothstep(0.5, 2.2, -mvPosition.z);
    mvPosition.xy += position.xy * size;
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
  varying float vAlpha, vSeed, vDrop;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float lump = 0.5 + 0.25 * sin(p.x * 3.3 + vSeed) + 0.25 * sin(p.y * 4.1 - vSeed * 1.3 + p.x * 2.0);
    float d = length(p) * mix(1.22 - 0.2 * lump, 1.0, vDrop);
    float soft = smoothstep(1.0, 0.0, d);
    float a = mix(soft * soft, soft, vDrop) * vAlpha;
    if (a < 0.004) discard;
    vec3 col = mix((vec3(0.46, 0.58, 0.76) + uTint * 0.3) * (0.75 + 0.35 * lump), vec3(0.95, 1.0, 1.1), vDrop);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export function mistMaterial(): THREE.ShaderMaterial {
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, uWind: { value: new THREE.Vector2(WIND[0], WIND[1]) }, ...fogUniforms() }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true })
}

/** Draws as many puffs as this kind of graphics card is given */
export function thin(cloud: THREE.InstancedBufferGeometry, quality: Quality): void {
  cloud.instanceCount = Math.min(PUFFS[quality], cloud.attributes.aKind.count)
}
