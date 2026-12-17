import * as THREE from 'three'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'
import { poolRadius } from './springShape'

/** Fog uniforms the renderer fills in for hand-made materials */
export const fogUniforms = () => ({ fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 100 } })

/** A flat sheet that follows the pool's outline: `uv.x` is how far to the edge (0 middle, 1 edge) */
export function waterSheet(y: number): THREE.BufferGeometry {
  const [rings, seg] = [10, 72]
  const pos: number[] = []
  const uv: number[] = []
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2
      const d = (r / rings) * (poolRadius(a) + 0.08)
      pos.push(Math.cos(a) * d, y, Math.sin(a) * d)
      uv.push(r / rings, a)
    }
  }
  const index: number[] = []
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s
      index.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  varying vec2 vP;
  varying float vT;
  varying vec3 vWorld;
  void main() {
    vP = position.xz;
    vT = uv.x;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime;
  uniform vec3 uTint;
  uniform vec3 uMoon;
  uniform vec4 uRip[4];
  varying vec2 vP;
  varying float vT;
  varying vec3 vWorld;

  vec2 hash2(float n) {
    return fract(sin(vec2(n * 127.1, n * 311.7)) * 43758.5453);
  }

  // One ring spreading from c, thinning as it grows
  float ring(vec2 p, vec2 c, float age, float amp) {
    float w = length(p - c) - age * 0.55;
    return amp * sin(w * 26.0) * exp(-w * w * 14.0) * exp(-age * 0.7) / (1.0 + age * 2.0);
  }

  // Where bubble i breaks the surface, and how many seconds ago
  vec2 bubbleAt(int i, out float age) {
    float period = 3.1 + float(i) * 1.7;
    float k = (uTime + float(i) * 2.3) / period;
    age = fract(k) * period;
    return (hash2(floor(k) * 7.0 + float(i) * 13.0) - 0.5) * 2.5;
  }

  // Rings only: bubbles popping, and where a hand touched
  float ripples(vec2 p) {
    float h = 0.0;
    for (int i = 0; i < 5; i++) {
      float age;
      vec2 c = bubbleAt(i, age);
      h += ring(p, c, age, 0.016);
    }
    for (int i = 0; i < 4; i++) h += ring(p, uRip[i].xy, uTime - uRip[i].z, 0.035 * uRip[i].w);
    return h;
  }

  // Height of the surface in metres: slow convection under the rings
  float height(vec2 p) {
    float t = uTime;
    vec2 q = p + 0.35 * vec2(sin(p.y * 1.3 + t * 0.21), cos(p.x * 1.1 - t * 0.17));
    return 0.007 * sin(q.x * 3.1 + t * 0.5) * sin(q.y * 2.7 - t * 0.4) + 0.003 * sin(dot(q, vec2(5.1, 3.7)) + t * 0.9) + ripples(p);
  }

  void main() {
    vec2 p = vP;
    float t = uTime;
    float e = 0.025;
    float h = height(p);
    // Slopes are exaggerated: the real ones are far too gentle to catch any light
    vec3 n = normalize(vec3(-(height(p + vec2(e, 0.0)) - h) / e * 7.0, 1.0, -(height(p + vec2(0.0, e)) - h) / e * 7.0));
    vec3 v = normalize(cameraPosition - vWorld);

    // Colour from within: green-pale at the shallow edge, deep turquoise in the middle, milky where it wells up
    vec2 q = p + 0.4 * vec2(sin(p.y * 1.7 + t * 0.2), cos(p.x * 1.5 - t * 0.16));
    float swirl = 0.5 + 0.5 * sin(q.x * 2.3 + 2.0 * sin(q.y * 1.9 + t * 0.15) - t * 0.12);
    float band = 0.5 + 0.5 * sin(length(q) * 5.0 - t * 0.35 + 2.0 * swirl);
    float depth = smoothstep(0.95, 0.2, vT);
    vec3 col = mix(vec3(0.08, 0.55, 0.5), vec3(0.0, 0.17, 0.32), depth);
    col = mix(col, vec3(0.25, 0.85, 0.8), 0.28 * swirl * (0.3 + depth));
    col *= 0.5 + 0.5 * band * depth + 0.4 * exp(-dot(p, p) * 0.7);

    // The sky laid over it, more towards the edge of view
    float fres = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 r = reflect(-v, n);
    vec3 sky = uTint * (0.8 + 0.5 * sin(r.x * 7.0 + r.z * 4.0 + t * 0.25)) * 1.2 + vec3(0.02, 0.05, 0.1);
    col = mix(col, sky, fres * 0.6);
    col += vec3(0.85, 0.93, 1.0) * pow(max(dot(r, uMoon), 0.0), 220.0) * 3.0;
    // A bright blister where a bubble has just broken
    for (int i = 0; i < 5; i++) {
      float age;
      vec2 c = bubbleAt(i, age);
      vec2 d = p - c;
      col += vec3(0.7, 1.0, 0.95) * exp(-dot(d, d) * 700.0) * exp(-age * 7.0) * 0.6;
    }
    // Crests of the rings catch the glow from below
    col += vec3(0.25, 0.75, 0.7) * clamp(abs(ripples(p)) * 45.0, 0.0, 1.0) * 0.3;

    // Mist lying on the surface, thickest by the stones; a pale line where water meets stone
    float mist = 0.5 + 0.5 * sin(q.x * 3.7 + t * 0.2) * sin(q.y * 3.1 - t * 0.17);
    col += vec3(0.3, 0.55, 0.58) * mist * mist * 0.14 * (0.3 + 0.7 * vT);
    col *= 1.0 - 0.35 * smoothstep(0.78, 0.93, vT);
    col += vec3(0.3, 0.6, 0.55) * smoothstep(0.93, 0.985, vT) * 0.3;

    gl_FragColor = vec4(col, 0.97 * smoothstep(1.0, 0.9, vT));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** The pool's surface; `ripple` sends a ring out from a point, locally */
export function createWater(y: number) {
  const rip = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -100, 0))
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, uMoon: { value: MOON }, uRip: { value: rip }, ...fogUniforms() }
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: true })
  let next = 0
  return {
    material,
    geometry: waterSheet(y),
    ripple(x: number, z: number, strength = 1) {
      rip[next].set(x, z, worldUniforms.uTime.value, strength)
      next = (next + 1) % rip.length
    },
  }
}
