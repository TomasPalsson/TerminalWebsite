import * as THREE from 'three'
import { SKY_LIB, WIDE_NOISE } from '../skyShaders'

/** Where the moon stands: east of the fjord, a third of the way up */
export const MOON = new THREE.Vector3(0.62, 0.52, -0.58).normalize()
/** East and north across the moon's face, to draw its seas by */
const EAST = new THREE.Vector3(0, 1, 0).cross(MOON).normalize()
const NORTH = MOON.clone().cross(EAST)

/** Sky, stars and far mountains all the way round; shared by the dome and everything that mirrors it */
export const WORLD_SKY = /* glsl */ `
  #define WORLD
  ${WIDE_NOISE}
  ${SKY_LIB}
  uniform float uStorm, uThrift;
  const vec3 MOON = vec3(${MOON.toArray().map((v) => v.toFixed(5)).join(',')});

  const vec3 MOON_EAST = vec3(${EAST.toArray().map((v) => v.toFixed(5)).join(',')});
  const vec3 MOON_NORTH = vec3(${NORTH.toArray().map((v) => v.toFixed(5)).join(',')});
  /** The band of the Milky Way lies square to this, and is measured round from the two after it */
  const vec3 GALAXY = vec3(0.75593, 0.25198, 0.60474);
  const vec3 GALAXY_ALONG = vec3(-0.62470, 0.0, 0.78087);
  const vec3 GALAXY_UP = vec3(-0.19677, 0.96773, -0.15741);

  /** The moon: its face with the seas on it, the glow round it, and the ring that ice in the air draws 22 degrees out */
  vec3 moonlight(vec3 d) {
    float c = dot(d, MOON);
    if (c < 0.86) return vec3(0.0);
    float off = acos(min(c, 1.0));
    vec3 col = vec3(0.30, 0.42, 0.60) * (pow(c, 900.0) * 0.55 + pow(c, 60.0) * 0.10);
    float ring = (off - 0.384) / 0.03;
    // Red on the inside of the ring, as the real one is
    col += mix(vec3(0.34, 0.30, 0.30), vec3(0.24, 0.32, 0.42), smoothstep(-1.0, 1.0, ring)) * exp(-ring * ring) * 0.028;
    float disc = smoothstep(0.0212, 0.0196, off);
    if (disc > 0.0) {
      vec2 face = vec2(dot(d, MOON_EAST), dot(d, MOON_NORTH)) / 0.0205;
      float seas = smoothstep(0.42, 0.62, fbm(face * 1.5 + vec2(4.2, 1.3))) * smoothstep(1.0, 0.5, length(face + vec2(0.15, -0.1)));
      float limb = sqrt(max(0.0, 1.0 - dot(face, face)));
      col += vec3(0.95, 0.97, 1.0) * disc * (1.0 - 0.6 * seas) * (0.62 + 0.38 * limb) * 2.4;
    }
    return col;
  }

  /** A faint river of stars from one horizon to the other, with the dark lane of dust down its middle */
  vec3 milkyWay(vec3 d) {
    float across = dot(d, GALAXY);
    float band = exp(-across * across * 16.0);
    if (band < 0.03) return vec3(0.0);
    // Measured along the band itself, from a point under the ground, so the clouds lie along it and nothing is stretched
    vec2 p = vec2(atan(dot(d, GALAXY_ALONG), dot(d, GALAXY_UP)) * 3.0, across * 7.0);
    float dust = fbm(p * 2.2 + 3.0);
    float lane = smoothstep(0.42, 0.6, dust) * exp(-across * across * 90.0);
    return (vec3(0.30, 0.34, 0.50) * smoothstep(0.25, 0.8, fbm(p * 1.4)) + vec3(0.22, 0.14, 0.20) * dust) * band * 0.11 * (1.2 - dust) * (1.0 - 0.7 * lane);
  }

  /**
   * Stars as the eye finds them: a few bright ones, many faint ones and a dust of them at the edge of sight, thicker
   * along the Milky Way. They are placed on a chart that keeps its squares square all the way up, so none is drawn
   * out near the top of the sky, and none is ever smaller than a pixel: a small one is made dimmer instead, so that
   * turning the head does not make them flicker.
   */
  vec3 starfield(vec3 d) {
    vec2 chart = d.xz / (1.0 + max(d.y, 0.0));
    float across = dot(d, GALAXY);
    float river = exp(-across * across * 16.0);
    vec3 col = vec3(0.0);
    for (float layer = 0.0; layer < 3.0; layer += 1.0) {
      if (layer > 1.5 && uThrift > 0.5) break;
      vec2 grid = chart * (34.0 + layer * layer * 52.0 + layer * 30.0);
      float pixel = max(length(dFdx(grid)), length(dFdy(grid)));
      vec2 cell = floor(grid);
      float seed = hash21(cell + layer * 17.0);
      if (seed < 0.84 - river * 0.2 * layer) continue;
      vec2 offset = vec2(hash21(cell + 3.1), hash21(cell + 7.7)) * 0.5 + 0.25;
      float size = max(mix(0.045, 0.09, hash21(cell + 11.0)) * (1.0 - layer * 0.25), pixel * 0.75);
      float dist = length(fract(grid) - offset);
      float shine = pow(hash21(cell + 31.0), 4.0) + 0.02;
      float held = min(1.0, 0.0036 / (size * size));
      // They tremble more the lower they stand
      float twinkle = 1.0 - (0.18 + 0.3 * (1.0 - d.y)) * (0.5 + 0.5 * sin(uTime * (1.5 + seed * 40.0) + seed * 90.0));
      vec3 tint = mix(vec3(0.66, 0.80, 1.0), vec3(1.0, 0.84, 0.66), pow(hash21(cell + 23.0), 1.6));
      float core = smoothstep(size, 0.0, dist);
      // The brightest have a little glow about them
      float flare = layer < 0.5 ? smoothstep(0.2, 0.0, dist) * shine * shine * 0.1 : 0.0;
      col += tint * (core * core * held * twinkle * shine * mix(4.0, 1.5, layer * 0.5) + flare);
    }
    return col;
  }

  /** One now and then; in a storm they rain */
  vec3 meteors(float az, float el) {
    vec3 col = vec3(0.0);
    for (float i = 0.0; i < 3.0; i += 1.0) {
      float period = mix(11.0 + i * 7.0, 1.6 + i * 0.7, uStorm);
      float turn = uTime / period + i * 0.37;
      float n = floor(turn);
      float k = fract(turn) * period / 0.9;
      if (k > 1.0) continue;
      vec2 from = vec2((hash21(vec2(n, i + 2.0)) - 0.5) * 6.2, 0.45 + hash21(vec2(n, i + 5.0)) * 0.7);
      vec2 way = normalize(vec2(hash21(vec2(n, i + 8.0)) - 0.5, -0.25 - hash21(vec2(n, i + 11.0)) * 0.4));
      vec2 head = from + way * k * 0.55;
      vec2 p = vec2(az, el) - head;
      // The sky's width shrinks towards the top
      p.x *= cos(el);
      float behind = clamp(dot(p, -way), 0.0, 0.16);
      float d = length(p + way * behind);
      col += vec3(0.85, 1.0, 0.95) * smoothstep(0.0032, 0.0, d) * (1.0 - behind / 0.16) * sin(k * 3.14159) * 3.0;
    }
    return col;
  }

  /**
   * Everything overhead in one direction. whole: 1 for the sky itself; 0 leaves out stars, Milky Way and meteors,
   * for water that is too restless to show them. haze: what far things fade into, that way.
   */
  vec3 night(vec3 d, float whole, out vec3 haze) {
    float az = atan(d.x, -d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));
    float up = max(el, 0.0);
    vec3 glow = skyGlow(az);
    haze = vec3(0.018, 0.052, 0.075) + glow * 0.07;
    vec3 col = mix(haze, vec3(0.0022, 0.005, 0.017), smoothstep(0.0, 0.75, up));
    vec3 curtains = aurora(az, up);
    float open = smoothstep(0.04, 0.22, el);
    if (whole > 0.5) {
      col += starfield(d) * smoothstep(0.05, 0.3, el) * (1.0 - min(0.75, dot(curtains, vec3(0.33))));
      col += (milkyWay(d) + meteors(az, el)) * open;
    }
    col += curtains;
    vec4 land = range(az, up, haze, glow);
    col = mix(col, land.rgb, land.a);
    if (abs(az) < 1.5) col += town(az, up) * 2.2;
    col += moonlight(d) * open;
    // The foot of the mountains sinks in mist over the water
    return mix(col, haze, smoothstep(0.03, 0.0, el));
  }

  vec3 heavens(vec3 d) {
    vec3 haze;
    return night(d, 1.0, haze);
  }
`

export const DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    // Always behind everything
    gl_Position = p.xyww;
  }
`

export const DOME_FRAG = /* glsl */ `
  varying vec3 vDir;
  ${WORLD_SKY}
  void main() {
    gl_FragColor = vec4(heavens(normalize(vDir)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
