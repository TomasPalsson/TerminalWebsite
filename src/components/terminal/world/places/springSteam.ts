import * as THREE from 'three'
import { seededRandom } from '../../random'
import { worldUniforms } from '../worldUniforms'
import { poolRadius } from './springShape'
import { fogUniforms } from './springWater'

export const PUFFS = 96

/** Two attributes a puff: [x, z, phase, speed] and [size, turn, weight, low] */
export function steamGeometry(count = PUFFS): THREE.InstancedBufferGeometry {
  const random = seededRandom(404)
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 1)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  g.setAttribute('uv', plane.attributes.uv)
  const [a, b] = [new Float32Array(count * 4), new Float32Array(count * 4)]
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2
    const d = Math.sqrt(random()) * poolRadius(angle) * 0.92
    const low = i % 5 < 2 ? 1 : 0
    a.set([Math.cos(angle) * d, Math.sin(angle) * d, random(), 0.032 + random() * 0.03], i * 4)
    b.set([(low ? 1.9 : 1.2) + random() * 0.8, random() * 6.28, 0.6 + random() * 0.4, low], i * 4)
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4))
  g.instanceCount = count
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aA;
  attribute vec4 aB;
  uniform float uTime;
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  varying float vSeed;
  varying float vLow;

  void main() {
    float life = fract(uTime * aA.w + aA.z);
    // Wind leans the whole plume, gusting a little; the higher a puff the further it has been carried
    vec2 wind = vec2(0.85, -0.3) * (0.8 + 0.4 * sin(uTime * 0.13)) + 0.2 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
    float rise = life * mix(4.3, 0.5, aB.w);
    vec3 c = vec3(aA.x, 0.16 + rise, aA.y);
    c.xz += wind * life * life * mix(5.5, 1.0, aB.w) + 0.14 * life * vec2(sin(uTime * 0.4 + aA.z * 30.0), cos(uTime * 0.33 + aA.z * 20.0));
    float size = aB.x * (0.6 + life * 1.5) * 0.9;
    float s = sin(aB.y + uTime * 0.05 * (aA.z - 0.5)), k = cos(aB.y + uTime * 0.05 * (aA.z - 0.5));
    vec2 corner = mat2(k, -s, s, k) * position.xy * size;
    vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
    mvPosition.xy += corner;
    // Thick low down, thinning as it climbs; never solid in the lens
    float body = pow(1.0 - life, 1.1) * smoothstep(0.0, 0.06, life) * mix(1.0, 0.7, aB.w);
    vAlpha = body * aB.z * smoothstep(0.7, 2.6, -mvPosition.z);
    vUv = uv;
    vLife = life;
    vSeed = aA.z * 40.0;
    vLow = aB.w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uTint;
  varying vec2 vUv;
  varying float vLife;
  varying float vAlpha;
  varying float vSeed;
  varying float vLow;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    // A soft, lumpy cloud rather than a disc
    float lump = 0.5 + 0.25 * sin(p.x * 3.3 + vSeed) + 0.25 * sin(p.y * 4.1 - vSeed * 1.3 + p.x * 2.0);
    float d = length(p) * (1.22 - 0.2 * lump);
    float soft = smoothstep(1.0, 0.0, d);
    float a = soft * soft * vAlpha * 0.72;
    // Turquoise from the water below, moonlight on the top
    vec3 low = vec3(0.12, 0.78, 0.74);
    vec3 high = vec3(0.42, 0.55, 0.78) + uTint * 0.3;
    vec3 col = mix(low, high, smoothstep(0.1, 0.75, vLife + vLow * 0.1)) * (0.75 + 0.35 * lump);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export function steamMaterial(): THREE.ShaderMaterial {
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, ...fogUniforms() }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true })
}
