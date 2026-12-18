import * as THREE from 'three'
import { seededRandom } from '../../random'
import { worldUniforms } from '../worldUniforms'

/**
 * Lights in the air that Yule brings, each one cloud of points whose every spark works out where it is from the
 * world's clock in the vertex shader: nothing is uploaded while they play.
 *   rockets  New Year's Eve over the far shore: shells go up one after another, burst, hang and fall.
 *   dancers  the thirteenth night: the hidden people's lights going round the elf rock in a ring.
 */
const POINT = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = pow(max(0.0, 1.0 - d), 2.4);
    if (core < 0.01) discard;
    gl_FragColor = vec4(vColor * core, 1.0);
  }
`

/** How many shells are in the air in turn, and the seconds each takes: up, and burning */
export const SHELLS = { count: 6, round: 4.6, rise: 1.3, burn: 2.6 } as const

const ROCKETS = /* glsl */ `
  uniform float uTime;
  uniform float uPixels;
  attribute vec3 aSpark;
  attribute float aShell;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  void main() {
    float round = ${SHELLS.round.toFixed(2)} + 0.9 * hash(aShell + 3.0);
    float t = uTime + aShell * 1.37;
    float go = floor(t / round);
    float at = t - go * round;
    float key = aShell * 17.0 + go;
    vec3 from = vec3((hash(key) - 0.5) * 150.0, 0.0, (hash(key + 1.0) - 0.5) * 40.0);
    float top = 46.0 + 40.0 * hash(key + 2.0);
    float up = min(at / ${SHELLS.rise.toFixed(2)}, 1.0);
    vec3 p = from + vec3(0.0, top * (1.0 - (1.0 - up) * (1.0 - up)), 0.0);
    float burn = max(0.0, at - ${SHELLS.rise.toFixed(2)});
    float size = 16.0 + 14.0 * hash(key + 4.0);
    // Flung out and slowed by the air, then falling
    p += aSpark * size * (1.0 - exp(-burn * 2.6)) - vec3(0.0, 3.2 * burn * burn, 0.0);
    float hue = hash(key + 5.0);
    vec3 tint = hue < 0.28 ? vec3(1.0, 0.25, 0.2) : hue < 0.52 ? vec3(0.3, 1.0, 0.45) : hue < 0.72 ? vec3(1.0, 0.8, 0.35) : hue < 0.88 ? vec3(0.45, 0.6, 1.0) : vec3(1.0, 0.95, 0.9);
    float lit = burn > 0.0 ? (1.0 - burn / ${SHELLS.burn.toFixed(2)}) * (0.75 + 0.25 * sin(uTime * 31.0 + aSpark.x * 40.0)) : (aSpark.y > 0.9 ? 0.6 : 0.0);
    vColor = (burn > 0.0 ? tint : vec3(1.0, 0.75, 0.45)) * max(lit, 0.0) * 1.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.5, uPixels * (burn > 0.0 ? 1.5 : 1.0) / -mv.z);
  }
`

const DANCERS = /* glsl */ `
  uniform float uTime;
  uniform float uPixels;
  attribute vec3 aSpark;
  varying vec3 vColor;
  void main() {
    // aSpark: where in the ring it started (turns), how far out, and a number of its own
    float turn = 6.2832 * (aSpark.x + uTime * 0.055 * (aSpark.z > 0.5 ? 1.0 : -1.0));
    float reach = aSpark.y + 0.25 * sin(uTime * 0.9 + aSpark.z * 30.0);
    float hop = abs(sin(uTime * 2.1 + aSpark.z * 50.0));
    vec3 p = vec3(sin(turn) * reach, 0.35 + 0.5 * hop * hop + 0.6 * aSpark.z, cos(turn) * reach);
    vec3 tint = aSpark.z < 0.33 ? vec3(1.0, 0.78, 0.35) : aSpark.z < 0.66 ? vec3(0.5, 1.0, 0.6) : vec3(1.0, 0.55, 0.8);
    vColor = tint * (1.1 + 0.6 * sin(uTime * 5.0 + aSpark.z * 80.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uPixels / -mv.z, 1.5, 22.0);
  }
`

function cloud(count: number, spark: (random: () => number, i: number) => [number, number, number], shell: (i: number) => number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed)
  const [sparks, shells] = [new Float32Array(count * 3), new Float32Array(count)]
  for (let i = 0; i < count; i++) {
    sparks.set(spark(random, i), i * 3)
    shells[i] = shell(i)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aSpark', new THREE.BufferAttribute(sparks, 3))
  g.setAttribute('aShell', new THREE.BufferAttribute(shells, 1))
  return g
}

const look = (vertexShader: string, pixels: number) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: POINT,
    uniforms: { uTime: worldUniforms.uTime, uPixels: { value: pixels } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })

/** The rockets: `count` sparks dealt among the shells, each with the way it is flung (a point on or in a ball) */
export function rockets(count: number): { shape: THREE.BufferGeometry; look: THREE.ShaderMaterial } {
  const shape = cloud(
    count,
    (random) => {
      const [u, a] = [random() * 2 - 1, random() * Math.PI * 2]
      const r = Math.sqrt(1 - u * u) * (0.82 + 0.18 * random())
      return [r * Math.cos(a), u, r * Math.sin(a)]
    },
    (i) => i % SHELLS.count,
    77
  )
  // They go up anywhere along 150 m of shore and 90 m into the air: one ball holds them all
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 50, 0), 130)
  return { shape, look: look(ROCKETS, 1500) }
}

/** The elves' lights: `count` of them in two rings that go round the rock opposite ways */
export function dancers(count: number, ring: number): { shape: THREE.BufferGeometry; look: THREE.ShaderMaterial } {
  const shape = cloud(count, (random, i) => [i / count + random() * 0.02, ring + (i % 2) * 0.9, random()], () => 0, 13)
  shape.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), ring + 3)
  return { shape, look: look(DANCERS, 150) }
}
