import { WORLD_SKY } from './sky'

export const WATER_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/**
 * The fjord: a dark swell that mirrors the aurora, the moon and the lamps, with the moon's light broken into a path
 * of glints; and where the land height says it is shallow, pancake ice, a lapping edge and the bottom showing through.
 *
 * Counted per pixel of open water: at most 10 noise and 5 picture lookups, fewer far out where the small waves are
 * left out (before: about 35 noise and 13 lookups, most of them for stars the water was too restless to show).
 */
export const WATER_FRAG = /* glsl */ `
  uniform sampler2D uLand;
  uniform float uLandSize;
  uniform vec4 uLamps[4];
  uniform vec3 uLampColors[4];
  uniform vec3 uAuroraTint;
  varying vec3 vWorld;
  ${WORLD_SKY}

  /** Height of the water: a long swell rolling in on the shore, and smaller waves that are left out where too far to see */
  float swell(vec2 p, vec2 small) {
    // Crests lie along the shore, so everything is longer east to west
    vec2 q = p * vec2(0.55, 1.0);
    float wide = noise(q * 0.55 + vec2(uTime * 0.22, uTime * 0.13));
    float h = 0.55 * wide + 0.3 * sin(p.y * 0.52 + p.x * 0.13 + uTime * 0.55 + wide * 2.4);
    if (small.x > 0.0) h += 0.5 * small.x * noise(q * 1.9 - vec2(uTime * 0.31, 0.0));
    if (small.y > 0.0) h += 0.2 * small.y * noise(q * 5.2 + vec2(0.0, uTime * 0.55));
    return h;
  }

  /** Pancake ice: x how far in from the rim of the nearest plate (below 0 is open water), y a number of that plate's own */
  vec2 pancake(vec2 p) {
    vec2 cell = floor(p);
    float a = 9.0, b = 9.0, id = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = cell + vec2(float(i), float(j));
      float own = hash21(g);
      float d = length(p - g - vec2(own, hash21(g + 17.0)));
      if (d < a) { b = a; a = d; id = own; } else b = min(b, d);
    }
    // Round where it has room, flat where it lies against its neighbour
    return vec2(min((b - a) * 0.5, 0.16 + 0.3 * fract(id * 7.3) - a), id);
  }

  void main() {
    vec3 ray = vWorld - cameraPosition;
    float dist = length(ray);
    ray /= dist;
    vec2 p = vWorld.xz;
    float e = 0.12 + dist * 0.004;
    vec2 small = vec2(smoothstep(260.0, 70.0, dist), smoothstep(50.0, 12.0, dist));
    float here = swell(p, small);
    // Flattens with distance, or the far water would boil
    float rough = 0.16 / (1.0 + dist * 0.045);
    vec3 n = normalize(vec3((here - swell(p + vec2(e, 0.0), small)) / e * rough, 1.0, (here - swell(p + vec2(0.0, e), small)) / e * rough));
    vec3 r = reflect(ray, n);
    r.y = abs(r.y) + 0.004;
    r = normalize(r);
    float fresnel = 0.06 + 0.94 * pow(1.0 - max(dot(-ray, n), 0.0), 4.0);
    vec3 haze;
    vec3 col = night(r, 0.0, haze) * fresnel + vec3(0.001, 0.007, 0.011);
    // The moon's road: every wavelet that tilts the right way throws a spark of it
    vec3 level = reflect(ray, normalize(vec3(n.x * 0.25, 1.0, n.z * 0.25)));
    float road = pow(max(dot(normalize(level), MOON), 0.0), 70.0);
    float spark = smoothstep(0.58, 0.82, noise(p * mix(7.0, 1.6, smoothstep(10.0, 120.0, dist)) + vec2(uTime * 1.1, -uTime * 0.8)));
    col += vec3(0.62, 0.76, 1.0) * road * (0.12 + 1.5 * spark) * fresnel;
    for (int i = 0; i < 4; i++) {
      // A lamp's reflection, drawn out towards the viewer
      vec3 to = normalize(uLamps[i].xyz - vWorld);
      col += uLampColors[i] * uLamps[i].w * pow(max(dot(r, to), 0.0), 260.0) * 2.4;
    }
    float land = texture2D(uLand, p / uLandSize + 0.5).r;
    float depth = vWorld.y - land;
    if (depth < 3.6) {
      // The black sand shows through the last of the water
      col = mix(vec3(0.004, 0.007, 0.009) + col * 0.45, col, smoothstep(0.0, 0.5, depth));
      vec3 lit = vec3(0.13, 0.18, 0.26) + uAuroraTint * 0.15 + haze;
      // Plates that have ground their rims round on each other, crowded at the shore and thinning out to sea
      vec2 q = p + 0.3 * vec2(noise(p * 0.7), noise(p * 0.7 + 7.0));
      vec2 plate = pancake(q * 1.5);
      float crowd = smoothstep(1.4, 0.15, depth + (noise(p * 0.12 + 2.0) - 0.5) * 1.6) * smoothstep(110.0, 50.0, dist);
      float ice = step(fract(plate.y * 3.1), crowd) * smoothstep(0.0, 0.035, plate.x) * smoothstep(0.02, 0.12, depth);
      float rim = smoothstep(0.1, 0.03, plate.x);
      vec3 floe = lit * (0.46 + 0.42 * rim + 0.22 * plate.y) * (0.8 + 0.4 * noise(q * 9.0));
      col = mix(col, floe, ice * 0.92);
      // Where it laps on the sand: a line of froth that runs up and back, and the lace the last one left further out
      float reach = depth / 0.07 + sin(uTime * 0.7 + p.x * 0.35) * 0.35 + (noise(p * 0.9) - 0.5) * 0.8;
      float froth = smoothstep(0.45, 0.0, abs(reach - 0.5)) + 0.45 * smoothstep(0.5, 0.0, abs(reach - 2.3));
      froth *= smoothstep(0.25, 0.6, noise(p * vec2(4.0, 7.0) + uTime * 0.15));
      col = mix(col, lit * 1.25, clamp(froth, 0.0, 1.0) * 0.8 * (1.0 - ice));
    }
    col = mix(col, haze, 1.0 - exp(-pow(dist / 260.0, 2.0)));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
