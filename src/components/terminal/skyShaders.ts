/** GLSL for the view outside: an aurora baked to a panorama each frame, and the landscape that samples it */

const HASH = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
`
/** Hashes the exact bits: far from the origin, arithmetic hashes round differently on either side of a cell and show its edges */
const HASH_BITS = /* glsl */ `
  precision highp int;
  float hash21(vec2 p) {
    uvec2 q = floatBitsToUint(p + 0.0) * uvec2(1597334673u, 3812015801u);
    uint n = (q.x ^ q.y) * 1597334673u;
    n = (n ^ (n >> 15u)) * 2246822519u;
    return float((n ^ (n >> 13u)) >> 8u) / 16777216.0;
  }
`
const NOISE_BODY = /* glsl */ `
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1;
      a *= 0.5;
    }
    return v;
  }
`

const NOISE = HASH + NOISE_BODY
/** The same, for open country */
export const WIDE_NOISE = HASH_BITS + NOISE_BODY

export const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

/**
 * Aurora panorama: x is azimuth (-90°..90°, 0 = straight out of the window), y is elevation (0..90°).
 * Each ray steps up through thin horizontal layers of the same drifting curtain pattern, so the
 * curtains get real height and perspective: green at the hem, teal above, violet at the tips.
 */
export const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSteps;
  uniform float uBlend;
  /** Half turns covered: 1 for the window, 2 outdoors */
  uniform float uSpan;
  /** 0 a quiet night … 1 a storm */
  uniform float uStorm;
  varying vec2 vUv;
  ${NOISE}

  float curtain(vec2 p, float t) {
    vec2 warp = vec2(fbm(p * 0.45 + vec2(t * 0.035, 0.0)), fbm(p * 0.45 + vec2(5.2, -t * 0.028)));
    vec2 q = p + (warp - 0.5) * 2.6;
    float ridge = 1.0 - abs(2.0 * noise(vec2(q.x * 0.28 + t * 0.012, q.y * 0.85)) - 1.0);
    float sheet = smoothstep(0.86 - uStorm * 0.22, 0.998, ridge);
    float rays = 0.12 + 1.05 * noise(vec2(q.x * 9.0 + q.y * 2.0, t * 0.4)) * (0.45 + 0.55 * noise(vec2(q.x * 23.0, t * 0.7 + 4.0)));
    float patches = smoothstep(0.28, 0.62, noise(p * 0.22 + vec2(t * 0.02, 9.0)));
    return sheet * rays * patches;
  }

  void main() {
    float az = (vUv.x - 0.5) * 3.14159265 * uSpan;
    float el = vUv.y * 1.5707963;
    vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
    float jitter = hash21(gl_FragCoord.xy + fract(uTime) * 61.0);
    vec3 sum = vec3(0.0);
    for (float i = 0.0; i < 48.0; i += 1.0) {
      if (i >= uSteps) break;
      float h = (i + jitter) / uSteps;
      float altitude = 1.0 + h * 0.85;
      vec2 p = d.xz * altitude / (d.y + 0.16);
      float density = curtain(p * 1.15 + (uSpan > 1.5 ? vec2(2.3, -4.1 + uTime * 0.012) : vec2(0.0)), uTime);
      vec3 low = vec3(0.12, 1.00, 0.36);
      vec3 mid = vec3(0.04, 0.78, 0.60);
      vec3 high = vec3(0.70, 0.18, 0.92);
      vec3 tint = h < 0.45 ? mix(low, mid, h / 0.45) : mix(mid, high, (h - 0.45) / 0.55);
      float profile = smoothstep(0.0, 0.07, h) * exp(-h * 2.4);
      sum += tint * density * profile;
    }
    sum *= 22.0 / uSteps;
    sum *= smoothstep(0.01, 0.2, el) * (uSpan > 1.5 ? 1.0 : 1.0 - smoothstep(1.2, 1.55, el));
    sum *= 1.0 + uStorm * 1.3;
    // Laid over the previous passes, so the sampling grain averages away
    gl_FragColor = vec4(sum, uBlend);
  }
`

export const SKY_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/** Needs NOISE before it. `WORLD` is defined outdoors, where the sky is seen all the way round. */
export const SKY_LIB = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uAurora;
  uniform sampler2D uMountains;
  #ifdef WORLD
  // Outdoors the curtains go all the way round
  #define AURORA_TURN 6.2831853
  #else
  #define AURORA_TURN 3.14159265
  #endif
  vec3 aurora(float az, float el) {
    vec3 c = texture2D(uAurora, vec2(az / AURORA_TURN + 0.5, clamp(el / 1.5707963, 0.002, 0.998))).rgb;
    #ifdef WORLD
    // Curtains seen edge on pile up; the eye would adjust
    c /= 1.0 + dot(c, vec3(0.33)) * 1.25;
    #endif
    return c;
  }

  vec3 stars(float az, float el) {
    vec3 col = vec3(0.0);
    for (float layer = 0.0; layer < 2.0; layer += 1.0) {
      vec2 grid = vec2(az, el) * (70.0 + layer * 75.0);
      vec2 cell = floor(grid);
      float seed = hash21(cell + layer * 17.0);
      if (seed > 0.86) {
        vec2 offset = vec2(hash21(cell + 3.1), hash21(cell + 7.7)) * 0.6 + 0.2;
        float dist = length(fract(grid) - offset);
        float size = mix(0.05, 0.13, hash21(cell + 11.0));
        float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + seed * 3.0) + seed * 90.0);
        vec3 tint = mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.88, 0.72), hash21(cell + 23.0));
        col += tint * smoothstep(size, 0.0, dist) * twinkle * pow(hash21(cell + 31.0), 3.0) * 2.2;
      }
    }
    return col;
  }

  // Elevation the top of the baked strip is squeezed down to, leaving most of the window to the sky
  #define MOUNTAIN_TOP 0.27
  /** Baked range (scripts/bake-mountains.html). R moonlight, G sky light, B haze, A coverage */
  vec4 range(float az, float el, vec3 haze, vec3 glow) {
    #ifdef WORLD
    // The baked half turns back on itself behind you, lower there
    if (abs(az) > 1.5707963) { az = sign(az) * 3.14159265 - az; el *= 1.5; }
    #endif
    vec4 baked = texture2D(uMountains, vec2(az / 3.14159265 + 0.5, clamp(el / MOUNTAIN_TOP, 0.001, 0.999)));
    vec2 light = baked.rg * baked.rg;
    vec3 col = light.x * vec3(0.30, 0.40, 0.56) + light.y * (glow * 0.34 + vec3(0.016, 0.026, 0.046));
    float mist = clamp(baked.b * 0.62 + 0.45 * exp(-el * 34.0), 0.0, 0.92);
    return vec4(mix(col, haze, mist), baked.a * smoothstep(MOUNTAIN_TOP, MOUNTAIN_TOP - 0.02, el));
  }

  /** Lit windows scattered along the far shore */
  vec3 town(float az, float el) {
    vec2 grid = vec2(az * 170.0, el * 300.0);
    vec2 cell = floor(grid);
    float rnd = hash21(cell);
    float district = smoothstep(0.35, 0.75, noise(vec2(az * 6.0, 2.0)));
    float band = step(0.0, cell.y) * step(cell.y, 2.0 * district);
    vec2 centre = 0.3 + 0.4 * vec2(hash21(cell + 3.0), hash21(cell + 9.0));
    float lit = step(0.80 - district * 0.22, rnd) * band * district;
    float core = smoothstep(0.34, 0.0, length(fract(grid) - centre));
    vec3 tint = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.86, 0.66), hash21(cell + 5.0));
    return tint * lit * core * (0.4 + 1.4 * hash21(cell + 7.0) * hash21(cell + 8.0));
  }

  vec3 skyGlow(float az) {
    return aurora(az, 0.42) * 0.6 + aurora(az * 0.8, 0.75) * 0.5 + vec3(0.02, 0.07, 0.06);
  }
  /** Colour everything far away fades into */
  vec3 hazeColor(float az) {
    return vec3(0.018, 0.052, 0.075) + skyGlow(az) * 0.07;
  }

  vec3 scene(float az, float el) {
    vec3 glow = skyGlow(az);
    vec3 horizon = hazeColor(az);
    vec3 col = mix(horizon, vec3(0.0022, 0.005, 0.017), smoothstep(0.0, 0.75, el));
    vec3 curtains = aurora(az, el);
    col += stars(az, el) * smoothstep(0.05, 0.3, el) * (1.0 - min(0.75, dot(curtains, vec3(0.33))));
    col += curtains;
    vec4 land = range(az, el, horizon, glow);
    col = mix(col, land.rgb, land.a);
    #ifdef WORLD
    if (abs(az) < 1.5)
    #endif
    col += town(az, el) * 2.2;
    return col;
  }
`

/**
 * Everything beyond the glass, shaded per view ray so it behaves as if it were kilometres away:
 * stars, the aurora panorama, a snowy range, a town on the shore and a fjord mirroring it all.
 */
export const SKY_FRAG = /* glsl */ `
  varying vec3 vWorld;
  ${NOISE}
  ${SKY_LIB}

  void main() {
    vec3 d = normalize(vWorld - cameraPosition);
    float az = atan(d.x, -d.z);
    float el = asin(d.y) + 0.035;
    vec3 col;
    if (el >= 0.0) {
      col = scene(az, el);
    } else {
      // Fjord: mirror the world, stretched by ripples that tighten toward the horizon
      float dist = 1.0 / max(0.004, -el);
      vec2 p = vec2(az * dist * 1.4, dist);
      float ripple = noise(p * vec2(1.0, 2.6) + vec2(0.0, uTime * 0.35)) - 0.5;
      float fine = noise(p * vec2(3.0, 8.0) - vec2(uTime * 0.2, 0.0)) - 0.5;
      float rEl = max(0.001, -el * 1.05 + ripple * 0.030 + fine * 0.012);
      vec3 mirror = scene(az + ripple * 0.008, rEl);
      float fresnel = mix(0.78, 0.34, smoothstep(0.0, 0.45, -el));
      col = mirror * fresnel + vec3(0.001, 0.005, 0.009);
      // Drift ice near the shore
      float ice = smoothstep(0.60, 0.66, fbm(p * vec2(1.3, 2.2) + 4.0)) * smoothstep(0.05, 0.16, -el);
      vec3 sheen = aurora(az, 0.5) * 0.12 + vec3(0.035, 0.055, 0.075);
      col = mix(col, sheen, ice * 0.75);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Snow moves entirely on the GPU: each flake falls, sways and wraps inside its box */
export const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uBox;
  uniform float uPixelRatio;
  attribute vec4 aSeed;
  varying float vAlpha;
  void main() {
    vec3 p = aSeed.xyz * uBox;
    p.y -= uTime * (0.16 + aSeed.w * 0.2);
    p.x += uTime * 0.07 + sin(uTime * (0.5 + aSeed.w) + aSeed.x * 40.0) * 0.12;
    p = mod(p, uBox) - uBox * 0.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uPixelRatio * (5.0 + aSeed.w * 7.0) / max(1.2, -mv.z);
    vAlpha = (0.12 + aSeed.w * 0.3) * smoothstep(0.8, 2.2, -mv.z);
  }
`

export const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vec3(0.62, 0.80, 0.86), smoothstep(0.5, 0.05, d) * vAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
