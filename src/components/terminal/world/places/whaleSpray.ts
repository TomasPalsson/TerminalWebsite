import * as THREE from 'three'
import { SEA_LEVEL } from '../terrain'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'

/** The clock every burst and ring is measured against: the whale's own, which never jumps */
export const fxClock = { value: 0 }
/**
 * Everything that happens on the water happens in this ball: the whale's box and the widest ring it throws, the
 * eiders off the beach and the seals' skerry. Foam and spray are placed by their shaders and are culled by it.
 */
export const WATERS = new THREE.Sphere(new THREE.Vector3(8, SEA_LEVEL, -95), 90)

/** Pixels per metre at one metre away; kept current by Whale */
export const fxScale = { value: 900 }

export const BLOW = 0
export const SPLASH = 1
export const STREAM = 2
export const CASCADE = 3

const SLOTS = 24
const PER = 120

const MOON_DIR = `const vec3 MOON_DIR = vec3(${MOON.toArray().map((v) => v.toFixed(5)).join(',')});`

/**
 * Every particle works out where it is from the burst it belongs to and the time since that began, so nothing
 * is uploaded while it flies: a burst is a vec4 of where and when, and a vec4 of what kind, how strong, which way.
 */
const SPRAY_VERT = /* glsl */ `
  uniform float uNow;
  uniform float uScale;
  uniform vec3 uTint;
  uniform vec4 uA[${SLOTS}];
  uniform vec4 uB[${SLOTS}];
  attribute vec4 aSeed;
  attribute float aSlot;
  attribute float aTrail;
  varying float vAlpha;
  varying float vSoft;
  varying float vLump;
  varying vec3 vColor;
  ${MOON_DIR}
  const float G = 9.8;
  const float SEA = ${SEA_LEVEL.toFixed(3)};

  vec3 drag(vec3 v, float k, float t) {
    return v * (1.0 - exp(-k * t)) / k;
  }
  vec3 fall(vec3 v, float t) {
    return v * t + vec3(0.0, -0.5 * G * t * t, 0.0);
  }

  void main() {
    int slot = int(aSlot + 0.5);
    vec4 a = uA[slot];
    vec4 b = uB[slot];
    float kind = b.x, power = b.y, yaw = b.z;
    float r0 = aSeed.x, r1 = aSeed.y, r2 = aSeed.z, r3 = aSeed.w;
    // Drops come in threes that share a path, one a hair behind the next, so they read as streaks
    bool streak = (kind > 0.5 && kind < 1.5 && r3 >= 0.6) || kind > 1.5;
    float lag = 0.0;
    if (streak) lag = aTrail * 0.03;
    else {
      r0 = fract(r0 + aTrail * 0.371); r1 = fract(r1 + aTrail * 0.617); r2 = fract(r2 + aTrail * 0.293);
    }
    vec3 fwd = vec3(sin(yaw), 0.0, cos(yaw));
    vec3 side = vec3(fwd.z, 0.0, -fwd.x);
    vec3 pos = a.xyz;
    float size = 0.1, life = 2.0, delay = 0.0, soft = 0.0, strength = 0.8;
    float since = uNow - a.w - lag;
    if (kind < 0.5) {
      // The blow: a tall bush of mist from two blowholes, slowed by the air as it climbs
      delay = r0 * 0.9;
      life = 2.6 + r2 * 1.5;
      float t = since - delay;
      float rise = clamp(t / life, 0.0, 1.0);
      vec3 v = side * ((r1 - 0.5) * 8.0) + fwd * ((r2 - 0.5) * 6.0) + vec3(0.0, 6.0 + r3 * 5.0, 0.0);
      pos += side * (r1 < 0.5 ? -0.11 : 0.11) + drag(v, 1.5, t) + vec3(0.6, 0.0, -0.2) * t * 0.5;
      size = (0.35 + r3 * 0.5) * (0.6 + 2.2 * pow(rise, 0.55));
      soft = 1.0;
      strength = 0.13;
    } else if (kind < 1.5) {
      // A splash: a dome of mist, and drops thrown out of it
      float az = r1 * 6.2832;
      if (r3 < 0.3) {
        delay = r0 * 0.3;
        life = 3.2 + r2 * 1.5;
        float t = since - delay;
        float sp = (2.5 + 5.0 * r2) * power;
        pos += drag(vec3(cos(az) * sp, (3.0 + 6.0 * r0) * power, sin(az) * sp), 1.0, t);
        size = power * (0.7 + 2.0 * pow(clamp(t / life, 0.0, 1.0), 0.5)) * (0.6 + 0.7 * r3);
        soft = 1.0;
        strength = 0.13;
      } else if (r3 < 0.6) {
        // The column: a narrow white pillar thrown up where the body went in
        delay = r0 * 0.5;
        life = 3.4 + r2 * 1.4;
        float t = since - delay;
        float sp = (0.6 + 2.4 * r2) * power;
        pos += drag(vec3(cos(az) * sp, (9.0 + 11.0 * r0) * power, sin(az) * sp), 1.1, t);
        size = power * (0.55 + 1.5 * pow(clamp(t / life, 0.0, 1.0), 0.5)) * (0.7 + 0.5 * r1);
        soft = 1.0;
        strength = 0.17;
      } else {
        delay = r0 * 0.25;
        life = 3.0;
        float t = since - delay;
        float el = 0.55 + 0.85 * r0;
        float sp = (4.0 + 12.0 * r2) * power;
        pos += fall(vec3(cos(az) * sp * cos(el) * 0.8, sp * sin(el) * 1.2, sin(az) * sp * cos(el) * 0.8), t);
        size = (power * (0.07 + 0.2 * r1 * r1) + 0.03) * (1.0 - 0.25 * aTrail);
        strength = 0.8 - 0.2 * aTrail;
      }
    } else if (kind < 2.5) {
      // Water running off the flukes in streams
      delay = r0 * 3.0;
      life = 2.2;
      float t = since - delay;
      pos += side * ((r1 - 0.5) * 4.4) + vec3(0.0, 0.1 * r2, 0.0) + fall(vec3((r2 - 0.5) * 0.5, -(0.2 + r3 * 0.8), (r3 - 0.5) * 0.5), t);
      size = 0.07 + 0.08 * r2;
    } else {
      // Sheets of water pouring off the body at the top of the leap
      delay = r0 * 0.8;
      life = 2.4;
      float t = since - delay;
      pos += fwd * ((r1 - 0.5) * 10.0) + side * ((r2 - 0.5) * 2.6) + vec3(0.0, (r3 - 0.5) * 1.6, 0.0) + fall(vec3(0.0, -0.3, 0.0), t);
      size = 0.1 + 0.14 * r3;
    }
    float t = since - delay;
    float env = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.5, 1.0, t / life));
    float alpha = (t < 0.0 || t > life || (soft < 0.5 && pos.y < SEA + 0.04)) ? 0.0 : env * strength;
    if (alpha <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0; vSoft = 0.0; vLump = 0.0; vColor = vec3(0.0);
      return;
    }
    vec4 mv = viewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(520.0, size * uScale / max(0.5, -mv.z));
    // Lit from the moon behind it, tinted by the aurora, brighter looking into the moon
    float toMoon = pow(max(dot(normalize(pos - cameraPosition), MOON_DIR), 0.0), 3.0);
    vec3 cool = vec3(0.34, 0.46, 0.64) + uTint * 0.5;
    vColor = mix(cool * 0.8, vec3(0.9, 0.97, 1.08), clamp(0.15 + toMoon * 0.85, 0.0, 1.0)) * (soft > 0.5 ? 0.82 : 1.25);
    vAlpha = alpha;
    vSoft = soft;
    vLump = r0 * 40.0;
  }
`

const SPRAY_FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vSoft;
  varying float vLump;
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    float lump = 0.97 + 0.03 * sin(c.x * 9.0 + vLump) * sin(c.y * 8.0 + vLump * 1.7);
    float a = vSoft > 0.5 ? exp(-d * d * 3.2) * lump : smoothstep(1.0, 0.35, d);
    gl_FragColor = vec4(vColor, vAlpha * a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export type Spray = { points: THREE.Points; burst: (kind: number, at: [number, number, number], yaw: number, power: number, slots?: number) => void }

/** Mist and drops as one draw call; `burst` starts a plume, a splash, a stream or a cascade */
export function createSpray(random: () => number): Spray {
  const count = SLOTS * PER
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  // Seeds come in threes that are the same, so a streak of drops has one path
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    if (i % 3 === 0) for (let k = 0; k < 4; k++) seeds[i * 4 + k] = random()
    else seeds.copyWithin(i * 4, (i - (i % 3)) * 4, (i - (i % 3)) * 4 + 4)
  }
  g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
  g.setAttribute('aTrail', new THREE.BufferAttribute(Float32Array.from({ length: count }, (_, i) => i % 3), 1))
  g.setAttribute('aSlot', new THREE.BufferAttribute(Float32Array.from({ length: count }, (_, i) => Math.floor(i / PER)), 1))
  const a = Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, -1e6))
  const b = Array.from({ length: SLOTS }, () => new THREE.Vector4())
  const material = new THREE.ShaderMaterial({
    vertexShader: SPRAY_VERT,
    fragmentShader: SPRAY_FRAG,
    uniforms: { uNow: fxClock, uScale: fxScale, uTint: worldUniforms.uAuroraTint, uA: { value: a }, uB: { value: b } },
    transparent: true,
    depthWrite: false,
  })
  g.boundingSphere = WATERS
  const points = new THREE.Points(g, material)
  points.raycast = () => null
  let next = 0
  const burst: Spray['burst'] = (kind, at, yaw, power, slots = 1) => {
    for (let i = 0; i < slots; i++) {
      a[next].set(at[0], at[1], at[2], fxClock.value)
      b[next].set(kind, power, yaw, 0)
      next = (next + 1) % SLOTS
    }
  }
  return { points, burst }
}
