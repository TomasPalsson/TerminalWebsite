import { DOME, G, JET, PLUME, SPITS, TALLEST } from './geyserCycle'
import { POOL, RUNS, WATER } from './geyserLayout'

/**
 * How the geyser's cloud is drawn (geyserJet.ts makes it). `aKind` says what a puff is, `aSeed` its four dice;
 * `uBurst` holds the two latest eruptions as [when, how strong], and a puff belongs to one or the other by its
 * last die. Everything is worked out from the time alone.
 */

const f = (n: number, digits = 2) => n.toFixed(digits)

/** Drops and clots thrown out of the jet, each on its own arc: small, bright, and drawn out along the way it flies */
const SPRAY = /* glsl */ `
  float sent = r0 * ${f(JET)};
  float t = since - sent;
  float v = v0 * (1.0 - 0.45 * (sent * sent) / ${f(JET * JET, 3)}) * (0.72 + 0.28 * r1);
  float up = v * t - 0.5 * G * t * t;
  float wide = fract(r1 * 7.3);
  c = vec3(0.0, ${f(WATER)} + up, 0.0);
  c.xz = ring * (0.12 + (0.3 + 2.7 * wide * wide) * t) + gust * t * t * 0.22;
  float alive = step(0.0, t) * step(-0.35, up) * step(0.02, burst.y);
  size = (0.07 + 0.2 * fract(r1 * 3.1)) * (1.0 + 0.5 * smoothstep(0.0, v / G, t));
  tall = 1.6 + 4.0 * abs(v - G * t) / v0;
  alpha = alive * mix(0.95, 0.55, smoothstep(0.0, 2.0 * v / G, t));
  vCol = mix(vec3(0.36, 0.82, 0.86), vec3(0.84, 0.92, 1.0), smoothstep(0.0, 0.5, t));
  vLook = 1.0;
`

/** Water that has spent its speed at the top and falls back in veils: slow at first, then as fast as rain, and leaning downwind */
const SHEET = /* glsl */ `
  float apex = v0 / G;
  float born = apex * (0.7 + 0.75 * r0);
  float t = since - born;
  float high = ${f(TALLEST, 1)} * burst.y * (0.5 + 0.5 * r1);
  float fallen = 7.5 * t - 3.75 * (1.0 - exp(-2.0 * t));
  c = vec3(0.0, ${f(WATER)} + high - fallen, 0.0);
  c.xz = ring * (0.3 + 1.3 * fract(r1 * 5.3) + 0.45 * t) + gust * (0.35 * born * born + 1.5 * t);
  size = (1.3 + 1.2 * r2) * (1.0 + 0.25 * t);
  tall = 2.3;
  alpha = step(0.0, t) * smoothstep(0.0, 0.35, t) * smoothstep(-0.6, 1.2, c.y) * 0.42 * step(0.02, burst.y);
  vCol = vec3(0.74, 0.86, 0.98);
  vLook = 2.0;
`

/** Steam off the column: born up and down it while it stands, climbing well over its top, then carried off and thinned by the wind */
const STEAM = /* glsl */ `
  float born = r0 * 3.6;
  float t = since - born;
  float life = ${f(PLUME.least, 1)} + ${f(PLUME.most - PLUME.least, 1)} * r1;
  float k = clamp(t / life, 0.0, 1.0);
  float h0 = ${f(TALLEST, 1)} * burst.y * fract(r1 * 5.7) * smoothstep(-0.3, 1.2, born);
  c = vec3(0.0, ${f(WATER)} + h0 + ${f(PLUME.climb, 1)} * (0.6 + 0.4 * burst.y) * (1.0 - exp(-t * 0.22)), 0.0);
  c.xz = ring * (0.5 * fract(r1 * 9.1) + t * 0.3) + gust * t * (0.5 + 0.04 * h0);
  size = (2.4 + 7.0 * sqrt(k)) * (0.75 + 0.5 * r2);
  alpha = step(0.0, t) * smoothstep(0.0, 0.6, t) * pow(1.0 - k, 1.25) * 0.5 * step(0.02, burst.y);
  turn = a + uTime * 0.06 * (r1 - 0.5);
  vCol = vec3(0.5, 0.62, 0.8);
`

/** The wisp over the pool, there all the time */
const WISP = /* glsl */ `
  float life = fract(uTime * (0.05 + 0.04 * r0) + r1);
  float out_ = sqrt(fract(r3 * 13.7)) * ${f(POOL.r * 0.75)};
  c = vec3(0.0, ${f(WATER)} + 0.1 + life * 5.5, 0.0);
  c.xz = ring * out_ + gust * life * life * 5.0 + 0.15 * life * vec2(sin(uTime * 0.4 + r1 * 30.0), cos(uTime * 0.33 + r1 * 20.0));
  size = (1.5 + 3.0 * life) * (0.7 + 0.6 * r2);
  alpha = pow(1.0 - life, 1.2) * smoothstep(0.0, 0.1, life) * 0.26;
  turn = a + uTime * 0.05 * (r1 - 0.5);
  vCol = mix(vec3(0.3, 0.6, 0.66), vec3(0.45, 0.56, 0.76), smoothstep(0.0, 0.35, life));
`

/** Where the fallen water drains down the apron it steams: low wisps along the three runs, from a few seconds after a burst till it has run off */
const RUNOFF = /* glsl */ `
  float latest = max(uBurst[0].x, uBurst[1].x);
  float drained = uTime - latest;
  float run = r3 < 0.34 ? ${f(RUNS[0], 3)} : r3 < 0.67 ? ${f(RUNS[1], 3)} : ${f(RUNS[2], 3)};
  float far = ${f(POOL.r + 0.3)} + 3.4 * r1;
  float life = fract(uTime * (0.13 + 0.08 * r0) + r1);
  float way = run + 0.14 * sin(far * 1.7 + floor(r3 * 3.0) * 2.1);
  c = vec3(cos(way) * far, 0.5 - 0.1 * far + life * 1.5, sin(way) * far);
  c.xz += gust * life * life * 0.8;
  size = (0.45 + 1.25 * life) * (0.7 + 0.6 * r2);
  // The water reaches the far end of a run later than the near
  alpha = (1.0 - life) * smoothstep(0.0, 0.15, life) * 0.3 * smoothstep(1.5 + far, 3.5 + far, drained) * smoothstep(46.0, 20.0, drained);
  turn = a;
  vCol = vec3(0.5, 0.62, 0.78);
`

/** Before it domes the pool spits: a few drops together, a hand high at first and waist high at the last */
const SPIT = /* glsl */ `
  float until = uNext - uTime;
  float group = floor(r3 * 4.0);
  float every = 1.5 + 0.45 * group;
  float t = fract(uTime / every + group * 0.37) * every;
  float near = smoothstep(${f(SPITS, 1)}, 1.0, until);
  float v = (1.3 + 2.0 * r0) * (0.6 + 1.3 * near);
  float up = v * t - 0.5 * G * t * t;
  c = vec3(0.0, ${f(WATER)} + up, 0.0);
  c.xz = ring * (0.08 + 0.2 * group + 0.55 * r1 * t) + vec2(cos(group * 2.4), sin(group * 2.4)) * 0.35;
  size = 0.07 + 0.1 * r1;
  tall = 1.0 + 1.5 * abs(v - G * t) / 4.0;
  alpha = step(-0.05, up) * 0.9 * step(${f(DOME * 0.5)}, until) * step(until, ${f(SPITS, 1)});
  vCol = vec3(0.6, 0.88, 0.92);
  vLook = 1.0;
`

export const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aSeed;
  attribute float aKind;
  uniform float uTime, uFew, uBlow, uNext;
  uniform vec2 uBurst[2];
  uniform vec2 uWind;
  uniform vec3 uMoon;
  varying vec2 vUv, vMoon;
  varying float vAlpha, vSeed, vLook, vBehind;
  varying vec3 vCol;
  const float G = ${f(G)};

  void main() {
    float r0 = aSeed.x, r1 = aSeed.y, r2 = aSeed.z, r3 = aSeed.w;
    vec2 burst = r3 < 0.5 ? uBurst[0] : uBurst[1];
    float since = uTime - burst.x;
    float v0 = sqrt(2.0 * G * ${f(TALLEST, 1)} * max(burst.y, 0.01));
    vec2 gust = uWind * (0.5 + 0.5 * uBlow) * (0.8 + 0.4 * sin(uTime * 0.13)) + 0.25 * vec2(sin(uTime * 0.31), cos(uTime * 0.23));
    float a = r2 * 6.2832;
    vec2 ring = vec2(cos(a), sin(a));
    vec3 c = vec3(0.0);
    float size = 0.0, alpha = 0.0, tall = 1.0, turn = 0.0;
    // 0 a cloud, 1 a drop of water, 2 a falling veil
    vLook = 0.0;
    if (aKind < 0.5) { ${SPRAY} }
    else if (aKind < 1.5) { ${STEAM} }
    else if (aKind < 2.5) { ${WISP} }
    else if (aKind < 3.5) { ${SHEET} }
    else if (aKind < 4.5) { ${RUNOFF} }
    else { ${SPIT} }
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
    vec3 moon = (viewMatrix * vec4(uMoon, 0.0)).xyz;
    vMoon = moon.xy;
    vBehind = max(-moon.z, 0.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

export const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uTint;
  uniform float uActivity;
  varying vec2 vUv, vMoon;
  varying float vAlpha, vSeed, vLook, vBehind;
  varying vec3 vCol;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float drop = step(0.5, vLook) * step(vLook, 1.5), veil = step(1.5, vLook);
    // Steam is a soft, lumpy cloud; a drop is a hard bright clot; a veil is strings of water with air between
    float lump = 0.5 + 0.25 * sin(p.x * 3.3 + vSeed) + 0.25 * sin(p.y * 4.1 - vSeed * 1.3 + p.x * 2.0);
    float strings = 0.5 + 0.5 * sin(p.x * 13.0 + vSeed * 3.0 + sin(p.y * 2.0 + vSeed) * 1.5);
    float d = length(p) * (1.22 - 0.2 * lump) * mix(1.0, 0.82, drop);
    float soft = smoothstep(1.0, 0.0, d);
    float a = mix(soft * soft, smoothstep(0.0, 0.7, soft), drop) * mix(1.0, 0.35 + 0.65 * strings * strings, veil) * vAlpha;
    if (a < 0.004) discard;
    // Lit from the moon's side, silver where the moon stands behind, and coloured by the curtains overhead
    float lit = 0.72 + 0.3 * dot(p, normalize(vMoon + 1e-4)) * (1.0 - drop) + 0.5 * pow(vBehind, 3.0) * (1.0 - soft);
    vec3 col = (vCol * lit + uTint * (0.16 + 0.3 * uActivity) * (1.0 - 0.6 * drop)) * (0.75 + 0.4 * lump);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
