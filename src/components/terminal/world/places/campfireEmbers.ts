import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../../random'
import { logGeometry, stoneGeometry } from './campfireForms'
import { FINISH, FOG_PARS, FOG_VERT, NOISE, fireUniforms, glowing } from './campfireShaders'
import { worldUniforms } from '../worldUniforms'

type Piece = { shape: THREE.BufferGeometry; at: [number, number, number]; turn: [number, number, number]; heat: number; fresh: number }

/** Glowing coals, charred logs leaning together, and the one fresh log that waits out of sight until it is fed */
export function coalsGeometry(): THREE.BufferGeometry {
  const random = seededRandom(12)
  const pieces: Piece[] = []
  for (let i = 0; i < 20; i++) {
    const a = random() * Math.PI * 2
    const r = Math.sqrt(random()) * 0.55
    const s = 0.05 + random() * 0.06
    pieces.push({ shape: stoneGeometry(s * 1.2, s * 0.8, s, i * 2.3, 2), at: [Math.sin(a) * r, s * 0.4, Math.cos(a) * r], turn: [0, random() * 6, 0], heat: 0.5 + random() * 0.5, fresh: 0 })
  }
  // Charred logs lying low round the middle, their ends propped on the coals
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3 + random() * 0.4
    const len = 0.5 + random() * 0.2
    const dir = new THREE.Vector3(-Math.sin(a) * 0.9, 0.38 + random() * 0.15, -Math.cos(a) * 0.9).normalize()
    const foot = new THREE.Vector3(Math.sin(a) * 0.55, 0.05, Math.cos(a) * 0.55)
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir))
    const mid = foot.addScaledVector(dir, len / 2)
    pieces.push({ shape: logGeometry(len, 0.05 + random() * 0.02, i * 4, { sides: 10, steps: 5 }), at: mid.toArray(), turn: [turn.x, turn.y, turn.z], heat: 0.6 + random() * 0.3, fresh: 0 })
  }
  pieces.push({ shape: logGeometry(0.8, 0.075, 5.5, { sides: 12, steps: 6 }), at: [0, 0.2, 0], turn: [0, 0.6, 0.25], heat: 0.9, fresh: 1 })
  const parts = pieces.map(({ shape, at, turn, heat, fresh }) => {
    const g = shape.index ? shape.toNonIndexed() : shape.clone()
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at))
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    g.setAttribute('aHeat', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(heat), 1))
    g.setAttribute('aNew', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(fresh), 1))
    return g
  })
  return mergeGeometries(parts)
}

const COALS_VERT = /* glsl */ `
  attribute float aHeat;
  attribute float aNew;
  uniform float uTime;
  uniform float uLogAt;
  varying vec3 vW;
  varying vec3 vN;
  varying float vHeat;
  varying float vNew;
  varying float vAge;
  void main() {
    vec3 p = position;
    float age = uTime - uLogAt;
    vNew = aNew;
    vHeat = aHeat;
    vAge = age;
    if (aNew > 0.5) {
      // Hidden until fed, then dropped on from above, bouncing once
      if (age < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float fall = max(0.0, 1.0 - age / 0.4);
      p.y += fall * fall * 1.5 + 0.05 * abs(sin(age * 11.0)) * exp(-age * 5.0);
      p.x += fall * 0.4;
    }
    vec4 world = modelMatrix * vec4(p, 1.0);
    vW = world.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const COALS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uHeat;
  varying vec3 vW;
  varying vec3 vN;
  varying float vHeat;
  varying float vNew;
  varying float vAge;
  ${NOISE}
  void main() {
    vec3 n = normalize(vN);
    vec3 w = pow(abs(n), vec3(4.0));
    w /= w.x + w.y + w.z;
    float c = fbm(vW.yz * 15.0) * w.x + fbm(vW.zx * 15.0) * w.y + fbm(vW.xy * 15.0) * w.z;
    float fine = vnoise(vW.xz * 40.0 + vW.y * 23.0);
    // Cracks in the char, each pulsing at its own pace
    float crack = smoothstep(0.5, 0.72, c + fine * 0.16);
    float pace = 1.3 + vHeat * 2.4;
    float pulse = 0.5 + 0.5 * sin(uTime * pace + c * 14.0 + vHeat * 40.0);
    pulse = pulse * 0.55 + 0.45 * vnoise(vec2(uTime * 1.6, c * 30.0));
    float fresh = vNew * exp(-max(vAge, 0.0) / 14.0);
    float glow = crack * (0.3 + 0.7 * pulse) * vHeat * uHeat + fresh * (0.35 + crack);
    vec3 ember = mix(vec3(0.75, 0.07, 0.01), vec3(2.6, 0.95, 0.18), clamp(glow, 0.0, 1.0));
    vec3 char = vec3(0.024, 0.02, 0.018) * (0.5 + c) + vec3(1.0, 0.3, 0.06) * 0.05 * max(n.y, 0.0);
    vec3 wood = mix(vec3(0.14, 0.08, 0.045), char, smoothstep(0.0, 22.0, vAge));
    vec3 base = mix(char, wood, vNew);
    gl_FragColor = vec4(base + ember * glow * 0.95, 1.0);
    ${FINISH}
  }
`

/** Opaque and unlit: it glows by itself */
export const coalsMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: COALS_VERT,
    fragmentShader: COALS_FRAG,
    uniforms: { uTime: worldUniforms.uTime, uHeat: fireUniforms.uHeat, uLogAt: fireUniforms.uLogAt },
  })

export const AMBIENT_SPARKS = 130
export const BURST_SPARKS = 150

/** Points with nothing but a seed each: where they are is worked out on the GPU, from the clock */
export function sparkGeometry(): THREE.BufferGeometry {
  const random = seededRandom(31)
  const total = AMBIENT_SPARKS + BURST_SPARKS
  const seed = new Float32Array(total * 4).map(() => random())
  const burst = new Float32Array(total).map((_, i) => (i < AMBIENT_SPARKS ? 0 : 1))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
  g.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1))
  return g
}

const SPARK_VERT = /* glsl */ `
  attribute vec4 aSeed;
  attribute float aBurst;
  uniform float uTime;
  uniform float uFlare;
  uniform float uBurstAt;
  uniform float uRes;
  uniform vec2 uWind;
  varying float vAlpha;
  varying float vAge;
  #include <fog_pars_vertex>
  void main() {
    float life = 1.8 + aSeed.x * 2.4;
    float t;
    float on = 1.0;
    float isBurst = step(0.5, aBurst);
    if (isBurst < 0.5) {
      float cycle = life * 1.7;
      t = mod(uTime + aSeed.y * cycle * 7.0, cycle);
      on = step(t, life) * step(aSeed.z, 0.55 + 0.45 * clamp(uFlare, 0.0, 1.0));
    } else {
      t = uTime - uBurstAt - aSeed.y * 0.45;
      on = step(0.0, t) * step(t, life * 1.1);
    }
    float tt = max(t, 0.0);
    float k = clamp(tt / life, 0.0, 1.0);
    vec2 disc = vec2(cos(aSeed.w * 40.0), sin(aSeed.w * 40.0)) * sqrt(aSeed.y) * 0.2;
    float up = 0.8 + aSeed.w * 1.5 + isBurst * 1.1;
    vec2 side = vec2(cos(aSeed.x * 37.0), sin(aSeed.x * 37.0)) * (0.3 + isBurst * 0.7) * aSeed.z;
    vec3 p = vec3(disc.x, 0.3, disc.y);
    // Rising on the heat, slowing as they cool, then carried off by the wind
    p.y += up * (1.0 - exp(-tt * 0.8)) / 0.8;
    p.xz += side * tt + uWind * (0.2 * tt * tt + 0.4 * tt) + 0.16 * vec2(sin(tt * 3.0 + aSeed.x * 50.0), cos(tt * 2.5 + aSeed.y * 50.0)) * sqrt(tt);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float flick = 0.65 + 0.35 * sin(uTime * 38.0 + aSeed.w * 90.0);
    vAlpha = on * smoothstep(0.0, 0.04, k) * pow(1.0 - k, 1.4) * flick;
    vAge = k;
    float size = (0.026 + aSeed.w * 0.03) * (1.0 - 0.5 * k);
    gl_PointSize = on > 0.5 ? clamp(size * uRes / max(-mv.z, 0.1), 1.5, 40.0) : 0.0;
    ${FOG_VERT}
  }
`

const SPARK_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vAge;
  ${FOG_PARS}
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 1.5);
    vec3 col = mix(vec3(3.2, 2.2, 0.9), vec3(2.2, 0.5, 0.07), smoothstep(0.0, 0.7, vAge));
    col = mix(col, vec3(1.2, 0.12, 0.02), smoothstep(0.6, 1.0, vAge));
    gl_FragColor = vec4(col, a * vAlpha * (1.0 - fogAmount()));
    ${FINISH}
  }
`

/** Sparks: one Points object, moved wholly by the vertex shader */
export const sparkMaterial = () =>
  glowing({
    vertexShader: SPARK_VERT,
    fragmentShader: SPARK_FRAG,
    uniforms: { uFlare: fireUniforms.uFlare, uBurstAt: fireUniforms.uBurstAt, uRes: fireUniforms.uRes, uWind: fireUniforms.uWind },
  })
