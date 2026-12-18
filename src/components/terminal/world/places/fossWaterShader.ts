/**
 * How the waterfall's water is drawn (fossWater.ts makes the sheet). `aFlow` is [across the flow -1..1, seconds
 * downstream of the lip, the kind of water, which skin of the fall or which run]. A pattern that is a function of
 * (seconds downstream - the time) stays with the water it was born on and so comes down at the water's own speed,
 * stretching as it gathers pace.
 */

export const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec4 aFlow;
  uniform float uTime, uBlow;
  uniform vec2 uWindWay;
  varying vec4 vFlow;
  varying vec3 vWorld;
  void main() {
    vFlow = aFlow;
    vec3 at = position;
    if (aFlow.z > 0.5 && aFlow.z < 1.5) {
      float fallen = aFlow.y, born = fallen - uTime;
      // The longer it has fallen the further the wind has carried it: a lean in an ordinary breeze, a swing in a gust
      float blow = (uBlow - 0.6) * (0.8 + 0.2 * sin(uTime * 0.9 + aFlow.w));
      at.xz += uWindWay * blow * 0.2 * fallen * fallen;
      // It leaves the lip in surges, and each swells the sheet on its way down
      float surge = sin(born * 5.3 + aFlow.w * 2.1) * 0.6 + sin(born * 11.0 + aFlow.x * 2.5 + aFlow.w) * 0.4;
      at.z -= surge * 0.07 * fallen;
      at.x += aFlow.x * surge * 0.05 * fallen + sin(born * 3.1 + aFlow.w * 4.0) * 0.03 * fallen;
    } else if (aFlow.z > 2.5) {
      // The boil heaves, most in the middle
      float k = 1.0 - aFlow.x;
      at.y += k * (0.14 * sin(uTime * 7.0 + aFlow.y * 3.0) * sin(uTime * 4.3 + aFlow.y * 5.0 + 1.0) + 0.09 * sin(uTime * 11.0 + aFlow.y * 2.0));
    }
    vWorld = (modelMatrix * vec4(at, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

/** Running water between frozen edges: dark, with the moon on every ripple; over the shingle it is shallow and the ice reaches further in */
const RUN = /* glsl */ `
  float side = abs(vFlow.x), beach = step(0.5, vFlow.w);
  float frozen = smoothstep(0.38 - 0.1 * beach, 0.6 - 0.08 * beach, side + (noise(vWorld.xz * 2.6) - 0.5) * 0.5);
  float ripple = noise(vec2(vFlow.x * 3.0, (vFlow.y - t) * 3.2));
  float fine = uThrift > 0.5 ? 0.5 : noise(vec2(vFlow.x * 9.0 + 4.0, (vFlow.y - t * 1.3) * 8.0));
  // It runs fast and broken: white on every riffle, the sky's colour in the slicks between
  col = vec3(0.02, 0.085, 0.12) + sky * 0.5 + (vec3(0.5, 0.66, 0.8) + sky) * smoothstep(0.42, 0.9, ripple * 0.7 + fine * 0.4) * 0.9;
  col = mix(col, ice(vWorld.xz), frozen);
  alpha = smoothstep(1.0, 0.86, side + (noise(vWorld.xz * 6.0) - 0.5) * 0.2) * mix(1.0, mix(0.82, 1.0, frozen), beach);
`

/**
 * Falling: glassy as it bends over the lip, drawn into white ropes as it gathers speed, and coming apart lower
 * down into clumps with air between them. The body holds together longest; the veils and strands tear first.
 */
const CURTAIN = /* glsl */ `
  float fallen = vFlow.y, skin = vFlow.w, x = vFlow.x;
  float born = fallen - t;
  float veil = min(skin, 1.0), strand = step(2.5, skin);
  float white = smoothstep(0.02, 0.4, fallen), apart = smoothstep(0.1, 1.25, fallen);
  float rope = noise(vec2(x * (7.0 - 4.0 * strand) + skin * 5.0, born * 2.2));
  float fine = uThrift > 0.5 ? 0.5 : noise(vec2(x * 26.0 + skin * 9.0, born * 6.0));
  float clump = noise(vec2(x * 1.7 + skin * 3.0, born * 1.15 + skin));
  float dense = rope * 0.5 + fine * 0.3 + clump * 0.55;
  float edge = abs(x) + (rope - 0.5) * 0.5 * white + (clump - 0.5) * 0.35 * apart;
  float body = smoothstep(1.02, 0.5, edge);
  float gap = mix(0.0, mix(0.4, 0.62, veil), apart);
  float torn = smoothstep(gap, gap + 0.3, dense);
  col = mix(vec3(0.04, 0.2, 0.26), vec3(0.6, 0.76, 0.93) + sky, white * (0.4 + 0.6 * smoothstep(0.35, 1.0, dense)));
  col *= 0.8 + 0.45 * fine;
  // Single drops turn in the moonlight where it has come apart
  if (uThrift < 0.5) col += vec3(0.8, 0.95, 1.1) * step(0.986, hash(floor(vec2(x * 34.0 + skin * 7.0, born * 22.0)))) * apart;
  alpha = body * mix(1.0, torn, white) * mix(0.8, 0.96, white) * (1.0 - 0.2 * veil);
`

/** The pool: churned white round where the fall strikes, rings going out from that, and a rim of ice the spray has not reached */
const STILL = /* glsl */ `
  vec2 p = vWorld.xz;
  float d = distance(p, uStrike);
  float churn = noise(p * 3.2 + vec2(0.0, t * 1.4)) * 0.6 + noise(p * 8.0 - vec2(t * 2.0, 0.0)) * 0.4;
  float foam = smoothstep(1.7, 0.6, d * (0.8 + 0.5 * noise(p * 1.9 + t * 0.3)) + (churn - 0.5) * 1.4);
  float rings = (0.5 + 0.5 * sin(d * 6.5 - t * 4.5)) * exp(-d * 0.55);
  col = vec3(0.008, 0.04, 0.06) + (vec3(0.4, 0.6, 0.72) + sky) * (rings * 0.22 + smoothstep(0.6, 0.9, churn) * 0.1);
  col = mix(col, (vec3(0.62, 0.76, 0.88) + sky * 0.5) * (0.6 + 0.5 * churn), foam * (0.55 + 0.45 * smoothstep(0.35, 0.6, churn)));
  // No ice where the water goes out to the sea
  float leaving = smoothstep(0.75, 0.97, dot(normalize(p - uPool.xy), normalize(uPool.zw)));
  float frozen = smoothstep(0.6, 0.74, vFlow.x + (noise(p * 1.7) - 0.5) * 0.3 - foam * 0.6 - leaving * 0.5);
  col = mix(col, ice(p), frozen);
`

/** Where it strikes: a heap of white water that never keeps its shape, ragged at its edge */
const BOIL = /* glsl */ `
  vec2 p = vWorld.xz;
  float churn = noise(p * 4.0 + vec2(t * 1.7, -t * 1.1)) * 0.6 + noise(p * 9.0 - vec2(t * 2.4, t * 0.6)) * 0.4;
  col = (vec3(0.7, 0.83, 0.96) + sky) * (0.5 + 0.65 * churn);
  alpha = smoothstep(1.0, 0.5, vFlow.x + (churn - 0.5) * 0.6) * (0.55 + 0.45 * churn);
`

export const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime, uThrift, uActivity;
  uniform vec3 uTint;
  uniform vec2 uStrike;
  uniform vec4 uPool;
  varying vec4 vFlow;
  varying vec3 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Ice as the frost leaves it on moving water: white and grainy, bluer where it is thick
  vec3 ice(vec2 p) {
    return mix(vec3(0.34, 0.5, 0.62), vec3(0.62, 0.74, 0.84), noise(p * 5.0)) * (0.8 + 0.3 * noise(p * 23.0)) + uTint * 0.12;
  }

  void main() {
    float t = uTime;
    vec3 col;
    float alpha = 1.0;
    // What the curtains overhead lend white water: more the livelier they are
    vec3 sky = uTint * (0.22 + 0.3 * uActivity);
    if (vFlow.z < 0.5) { ${RUN} }
    else if (vFlow.z < 1.5) { ${CURTAIN} }
    else if (vFlow.z < 2.5) { ${STILL} }
    else { ${BOIL} }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
