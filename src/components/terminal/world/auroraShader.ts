import { WIDE_NOISE } from '../skyShaders'

/**
 * The aurora outdoors, drawn into the panorama the sky reads (x is the way round, y is how high: see `AuroraPanorama`).
 * It is one sheet pattern on the ground plan of the sky, about a hundred kilometres up, that every ray of sight steps
 * up through along the earth's field: so curtains have height, a sharp lower border, and rays that run together at a
 * point just south of straight up when they stand overhead, which is the corona.
 *
 * What the pattern is depends on where the substorm stands (`substorm()` in skyLife.ts):
 *   uLife  x the quiet arc · y the breakup · z pulsating patches · w how far north the arc lies (0 is overhead)
 *   uForm  x the time the folds move by · y how far east the surge is · z how hard the sheets fold · w how rayed
 *   uFlare a light of the hunt has just reached the sky, 1 … 0: every curtain brighter, the dark between them left dark
 *
 * Counted per step of a ray: 6 noise for a quiet arc, 7 in a breakup (the pattern before it took 12), and 2 more
 * once per ray for the patches. No picture is read.
 */
export const WORLD_AURORA_FRAG = /* glsl */ `
  uniform float uTime, uSteps, uBlend, uSpan, uStorm, uFlare;
  uniform vec4 uLife, uForm;
  varying vec2 vUv;
  ${WIDE_NOISE}

  /** How much light there is at a spot on the plan */
  float sheets(vec2 p) {
    float t = uForm.x;
    vec2 warp = vec2(noise(p * 0.42 + vec2(t * 0.035, 1.7)), noise(p * 0.42 + vec2(5.2, -t * 0.028)))
      + 0.45 * vec2(noise(p * 1.15 + vec2(-t * 0.06, 8.0)), noise(p * 1.15 + vec2(3.3, t * 0.05)));
    vec2 q = p + (warp - 0.72) * uForm.z;
    float lat = q.y - uLife.w;
    float rays = noise(vec2(q.x * 9.0 + q.y * 2.0, t * 0.4)) * (0.45 + 0.55 * noise(vec2(q.x * 23.0, q.y * 6.0 + t * 0.7)));
    float rayed = mix(1.0, 0.1 + 2.6 * rays, uForm.w);
    // The quiet arc: one thin sheet from east to west, and a fainter one behind it
    float arc = smoothstep(0.2, 0.0, abs(lat)) + 0.45 * smoothstep(0.16, 0.0, abs(lat - 0.8));
    float light = arc * uLife.x * rayed;
    if (uLife.y > 0.01) {
      // The breakup: many sheets, folding, in a band that widens until it fills the sky; a surge runs west through them
      float ridge = 1.0 - abs(2.0 * noise(vec2(q.x * 0.28 + t * 0.012, q.y * 0.85)) - 1.0);
      float band = exp(-lat * lat / (0.4 + 9.0 * uLife.y * uLife.y));
      float surge = 1.0 + 0.9 * exp(-(q.x - uForm.y) * (q.x - uForm.y) * 0.12);
      // Between the sheets single rays stand: overhead they are what runs together into the corona
      float sheet = smoothstep(0.93 - 0.05 * uLife.y, 0.996, ridge) + 0.38 * smoothstep(0.3, 0.75, rays);
      light += sheet * band * (0.03 + 1.15 * rays * rays) * surge * uLife.y;
    }
    return light;
  }

  /** Dim patches that switch on and off, each in its own time */
  float patches(vec2 p) {
    float own = noise(p * 0.45 + vec2(7.0, uTime * 0.004));
    float shape = smoothstep(0.36, 0.8, noise(p * 1.9 + vec2(uTime * 0.012, 3.0)));
    // The pulse runs through them as a wave, so neighbours are out of step
    return shape * smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(uTime * 0.9 + own * 5.0));
  }

  void main() {
    float az = (vUv.x - 0.5) * 3.14159265 * uSpan;
    float el = vUv.y * 1.5707963;
    vec3 d = vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el));
    vec2 plan = d.xz / (d.y + 0.16);
    float jitter = hash21(gl_FragCoord.xy + fract(uTime) * 61.0);
    // Green from oxygen; its red far above; and under an active curtain the pink hem that nitrogen gives
    vec3 green = vec3(0.10, 1.00, 0.34);
    vec3 top = mix(vec3(0.85, 0.10, 0.16), vec3(0.62, 0.16, 0.92), uStorm * 0.8);
    vec3 hem = mix(green, vec3(1.0, 0.32, 0.62), min(1.0, uLife.y * uLife.y * 1.4));
    float tall = mix(3.6, 1.9, uLife.y);
    vec3 sum = vec3(0.0);
    for (float i = 0.0; i < 48.0; i += 1.0) {
      if (i >= uSteps) break;
      float h = (i + jitter) / uSteps;
      // The field leans: what is higher up stands further south
      float light = sheets(plan * (1.0 + h * 0.85) + vec2(0.0, 0.24 * h));
      vec3 tint = mix(mix(hem, green, smoothstep(0.02, 0.11, h)), top, smoothstep(0.3, 0.95, h) * 0.6);
      sum += tint * light * smoothstep(0.0, 0.03, h) * exp(-h * tall);
    }
    sum *= 22.0 / uSteps;
    if (uLife.z > 0.01) sum += vec3(0.30, 0.95, 0.50) * patches(plan * 1.06) * uLife.z * 0.36;
    sum *= smoothstep(0.01, 0.2, el) * (1.0 + uStorm * 1.3 + 0.5 * uFlare);
    // Laid over the previous passes, so the sampling grain averages away
    gl_FragColor = vec4(sum, uBlend);
  }
`
