import * as THREE from 'three'
import { SKY_LIB, WIDE_NOISE } from '../skyShaders'
import { WIND } from './heath'
import { WEATHER } from './skyLife'

/** Where the moon stands: east of the fjord, a third of the way up */
export const MOON = new THREE.Vector3(0.62, 0.52, -0.58).normalize()
/** East and north across the moon's face, to draw its seas by */
const EAST = new THREE.Vector3(0, 1, 0).cross(MOON).normalize()
const NORTH = MOON.clone().cross(EAST)

/** Metres up at which the shower's cloud lies, as the sky draws it */
export const CLOUD_BASE = 220

/**
 * How much cloud hides the sky in a direction, 0 to 1: the veil of thin high cloud that drifts over, and the cloud
 * a snow shower comes under (a band across the wind, seen from where the camera stands). Needs noise, `uTime`,
 * `uThrift` and `uWeather` before it. Nothing is worked out on a clear night; under `uThrift` the veil is 2 noise
 * instead of 4.
 */
export const CLOUD_COVER = /* glsl */ `
  float cloudCover(vec3 d) {
    float cover = 0.0;
    float up = max(d.y, 0.0);
    if (uWeather.x > 0.01) {
      // Combed out along the wind, as cirrus is
      vec2 c = d.xz / (up + 0.24) * mat2(${WIND[0].toFixed(2)}, ${(-WIND[1]).toFixed(2)}, ${WIND[1].toFixed(2)}, ${WIND[0].toFixed(2)}) * vec2(0.55, 1.5) + vec2(uTime * 0.016, 0.0);
      float n = uThrift > 0.5 ? noise(c) * 0.62 + noise(c * 2.6 + 3.1) * 0.38 : fbm(c) * 1.07;
      cover = smoothstep(0.6 - 0.4 * uWeather.x, 0.9 - 0.3 * uWeather.x, n) * min(1.0, uWeather.x * 1.6);
    }
    if (uWeather.y > 0.01) {
      float along = dot(cameraPosition.xz, vec2(${WIND[0].toFixed(2)}, ${WIND[1].toFixed(2)})) + ${CLOUD_BASE.toFixed(1)} * dot(d.xz, vec2(${WIND[0].toFixed(2)}, ${WIND[1].toFixed(2)})) / max(d.y, 0.02);
      cover = max(cover, smoothstep(210.0, 90.0, abs(along - uWeather.z)) * min(1.0, uWeather.y * 1.5));
    }
    return cover;
  }
  /** How hard it snows where the camera stands, 0 to 1: from inside a shower nothing far off is seen */
  float snowedIn() {
    return uWeather.y * smoothstep(${WEATHER.shower.half.toFixed(1)}, ${(WEATHER.shower.half * 0.45).toFixed(1)}, abs(dot(cameraPosition.xz, vec2(${WIND[0].toFixed(2)}, ${WIND[1].toFixed(2)})) - uWeather.z));
  }
`

/** Sky, stars and far mountains all the way round; shared by the dome and everything that mirrors it */
export const WORLD_SKY = /* glsl */ `
  #define WORLD
  ${WIDE_NOISE}
  ${SKY_LIB}
  uniform float uStorm, uThrift;
  uniform vec4 uWeather;
  ${CLOUD_COVER}
  const vec3 MOON = vec3(${MOON.toArray().map((v) => v.toFixed(5)).join(',')});

  const vec3 MOON_EAST = vec3(${EAST.toArray().map((v) => v.toFixed(5)).join(',')});
  const vec3 MOON_NORTH = vec3(${NORTH.toArray().map((v) => v.toFixed(5)).join(',')});
  /** The band of the Milky Way lies square to this, and is measured round from the two after it */
  const vec3 GALAXY = vec3(0.75593, 0.25198, 0.60474);
  const vec3 GALAXY_ALONG = vec3(-0.62470, 0.0, 0.78087);
  const vec3 GALAXY_UP = vec3(-0.19677, 0.96773, -0.15741);

  /**
   * The moon: its face with the seas on it, the glow round it, and the ring that ice in the air draws 22 degrees
   * out, plainer the more ice there is. Behind cloud (cover) it is dimmer and wears a corona: a pale disc of light
   * with a rusty rim, and a faint second ring.
   */
  vec3 moonlight(vec3 d, float cover) {
    float c = dot(d, MOON);
    if (c < 0.86) return vec3(0.0);
    float off = acos(min(c, 1.0));
    vec3 col = vec3(0.30, 0.42, 0.60) * (pow(c, 900.0) * 0.55 + pow(c, 60.0) * 0.10);
    float ring = (off - 0.384) / 0.03;
    // Red on the inside of the ring, as the real one is
    col += mix(vec3(0.34, 0.30, 0.30), vec3(0.24, 0.32, 0.42), smoothstep(-1.0, 1.0, ring)) * exp(-ring * ring) * 0.028 * (0.6 + 1.4 * max(cover, uWeather.w));
    if (cover > 0.0) {
      vec2 rim = (off - vec2(0.047, 0.078)) / 0.013;
      col += cover * (vec3(0.50, 0.58, 0.66) * exp(-off * off / 0.0011) * 0.7 + vec3(0.60, 0.34, 0.16) * exp(-rim.x * rim.x) * 0.32 + vec3(0.16, 0.36, 0.38) * exp(-rim.y * rim.y) * 0.11);
    }
    float disc = smoothstep(0.0212, 0.0196, off);
    if (disc > 0.0) {
      vec2 face = vec2(dot(d, MOON_EAST), dot(d, MOON_NORTH)) / 0.0205;
      float seas = smoothstep(0.42, 0.62, fbm(face * 1.5 + vec2(4.2, 1.3))) * smoothstep(1.0, 0.5, length(face + vec2(0.15, -0.1)));
      float limb = sqrt(max(0.0, 1.0 - dot(face, face)));
      col += vec3(0.95, 0.97, 1.0) * disc * (1.0 - 0.6 * seas) * (0.62 + 0.38 * limb) * 2.4 * (1.0 - 0.5 * cover);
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

  /**
   * Everything overhead in one direction. whole: 1 for the sky itself; 0 leaves out stars, Milky Way and cloud,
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
    float cover = 0.0;
    if (whole > 0.5) {
      cover = max(cloudCover(d), snowedIn());
      col += starfield(d) * smoothstep(0.05, 0.3, el) * (1.0 - min(0.75, dot(curtains, vec3(0.33)))) * (1.0 - cover) * (1.0 - cover);
      col += milkyWay(d) * open * (1.0 - cover);
    }
    col += curtains * (1.0 - 0.6 * cover);
    // Cloud is lit from behind by the moon, most where it stands near it, and takes the colour of the sky's glow
    if (cover > 0.0) col += cover * (vec3(0.016, 0.022, 0.032) + glow * 0.11 + vec3(0.30, 0.42, 0.60) * (0.012 + 0.11 * pow(max(dot(d, MOON), 0.0), 5.0)));
    vec4 land = range(az, up, haze, glow);
    col = mix(col, land.rgb, land.a);
    if (abs(az) < 1.5) col += town(az, up) * 2.2;
    // Falling snow hides the far shore
    if (whole > 0.5 && uWeather.y > 0.01) col = mix(col, vec3(0.030, 0.040, 0.056) + glow * 0.1, snowedIn() * 0.95);
    col += moonlight(d, cover) * open;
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
