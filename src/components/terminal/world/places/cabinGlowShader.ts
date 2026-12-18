import { FACE_CAMERA, NOISE } from './cabinSprites'
import { STOVE, WINDOW } from './cabinDims'

/** What each quad of the glow mesh is, by the kind number in its vertices */
export const KIND = { back: 0, front: 1, glass: 2, pool: 3, bulb: 4, smoke: 5 } as const

/** Seconds a puff of smoke takes to climb and fade */
export const SMOKE_LIFE = 11

const SMOKE_PLACE = /* glsl */ `
  // Where a puff is, and how wide: it climbs, the wind leans it over and it spreads as it goes
  vec4 smokePlace(vec4 seed, out float age) {
    age = fract(uTime / ${SMOKE_LIFE.toFixed(1)} + seed.x);
    float gust = (0.75 + 0.25 * sin(uTime * 0.13 + 1.0) + 0.12 * sin(uTime * 0.41)) * (0.55 + 0.45 * uWind);
    vec2 wind = vec2(1.0, 0.3) * gust;
    vec3 at = vec3(${STOVE.x.toFixed(2)}, 5.5, ${STOVE.z.toFixed(2)});
    at.y += age * 4.6 * (1.0 - age * 0.35);
    at.xz += wind * (age * 0.5 + age * age * 4.4);
    at.xz += vec2(sin(age * 7.0 + seed.y * 6.28), cos(age * 6.0 + seed.z * 6.28)) * 0.2 * age;
    return vec4(at, 0.35 + age * 2.1 * (0.7 + seed.w * 0.6));
  }
`

export const VERT = /* glsl */ `
  attribute float aKind;
  attribute vec4 aA;
  attribute vec4 aB;
  uniform float uTime, uWind;
  varying vec2 vUv;
  varying float vKind;
  varying float vAge;
  varying vec4 vA;
  varying vec4 vB;
  ${FACE_CAMERA}
  ${SMOKE_PLACE}
  void main() {
    vUv = uv;
    vKind = aKind;
    vA = aA;
    vB = aB;
    vAge = 0.0;
    if (aKind < 3.5) {
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    } else if (aKind < 4.5) {
      gl_Position = faceCamera(position, uv - 0.5, aA.x);
    } else {
      vec4 puff = smokePlace(aA, vAge);
      gl_Position = faceCamera(puff.xyz, uv - 0.5, puff.w);
    }
  }
`

const WINDOW_VIEW = /* glsl */ `
  vec4 glass() {
    vec2 size = vec2(${WINDOW.w.toFixed(2)}, ${WINDOW.h.toFixed(2)});
    vec2 m = min(vUv, 1.0 - vUv) * size;
    float edge = min(m.x, m.y);
    // Frost creeps in from the edges, further up from the bottom
    float grain = vnoise(vUv * size * 14.0) * 0.6 + vnoise(vUv * size * 40.0) * 0.4;
    float frost = smoothstep(0.30, 0.0, edge + (grain - 0.5) * 0.28 + vUv.y * 0.06 - 0.03);
    float streak = smoothstep(0.08, 0.0, abs(vUv.x * 0.9 - vUv.y * 0.55 - 0.35 + 0.05 * sin(uTime * 0.08)));
    vec3 col = vec3(0.56, 0.56, 0.58) * frost + vec3(0.30, 0.55, 0.45) * streak * 0.5;
    float a = clamp(frost * 0.62 + streak * 0.07 + 0.025, 0.0, 0.8);
    return vec4(col * a, a);
  }
  vec4 room() {
    vec2 uv = vUv;
    if (vKind > 0.5) {
      // The cat breathes: the loaf of it rises and settles
      vec2 q = smoothstep(uCat.xy, uCat.xy + vec2(0.01), uv) * smoothstep(uCat.zw, uCat.zw - vec2(0.01), uv);
      uv.y -= q.x * q.y * 0.0028 * (0.5 + 0.5 * sin(uTime * 1.5));
    }
    vec4 c = texture2D(uMap, vec2(uv.x, uv.y * 0.5 + (vKind > 0.5 ? 0.0 : 0.5)));
    float lamp = 1.0 + 0.03 * sin(uTime * 8.3) * sin(uTime * 2.9) + 0.02 * sin(uTime * 0.6);
    return vec4(c.rgb * c.a * 1.0 * lamp, c.a);
  }
`

const SPRITES = /* glsl */ `
  vec4 pool() {
    float d = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
    float flicker = 1.0 + 0.05 * sin(uTime * 2.3 + vB.w * 5.0) * sin(uTime * 0.7 + vB.w);
    return vec4(vB.rgb * pow(1.0 - d, 2.2) * flicker, 0.0);
  }
  vec4 bulb() {
    float d = length(vUv - 0.5) * 2.0;
    float phase = vA.y;
    float twinkle = 0.9 + 0.1 * sin(uTime * (1.3 + fract(phase) * 0.9) + phase * 3.0) + 0.04 * sin(uTime * 7.0 + phase);
    float core = smoothstep(0.2, 0.04, d);
    float halo = pow(max(0.0, 1.0 - d), 3.2) * 0.55;
    return vec4(vB.rgb * (core * 1.4 + halo) * twinkle, 0.0);
  }
  vec4 smoke() {
    vec2 p = (vUv - 0.5) * 2.0;
    float edge = length(p) + (vnoise(vUv * 4.0 + vA.w * 17.0 + uTime * 0.05) - 0.5) * 0.7;
    float body = smoothstep(1.0, 0.25, edge);
    float fade = smoothstep(0.0, 0.07, vAge) * pow(1.0 - vAge, 1.4);
    // Cold blue-grey in the moon, orange at the foot where the stove's glow still reaches it
    vec3 cold = mix(vec3(0.13, 0.15, 0.20), vec3(0.34, 0.40, 0.50), smoothstep(0.1, 0.8, vAge));
    vec3 warm = vec3(1.0, 0.5, 0.2) * (1.0 - smoothstep(0.0, 0.3, vAge)) * (0.9 - p.y * 0.5) * 1.5;
    float a = body * fade * 0.5;
    return vec4((cold + warm) * a, a);
  }
`

/** One fragment shader for everything that glows: the lit room behind the glass, pools of light, bulbs and smoke */
export const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform vec4 uCat;
  varying vec2 vUv;
  varying float vKind;
  varying float vAge;
  varying vec4 vA;
  varying vec4 vB;
  ${NOISE}
  ${WINDOW_VIEW}
  ${SPRITES}
  void main() {
    vec4 c;
    if (vKind < 1.5) c = room();
    else if (vKind < 2.5) c = glass();
    else if (vKind < 3.5) c = pool();
    else if (vKind < 4.5) c = bulb();
    else c = smoke();
    gl_FragColor = c;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
