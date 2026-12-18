import { WIDE_NOISE } from '../skyShaders'
import { WIND } from './heath'
import { CLOUD_BASE } from './sky'
import { WEATHER } from './skyLife'

const WIND_GLSL = `vec2(${WIND[0].toFixed(2)}, ${WIND[1].toFixed(2)})`
const { half } = WEATHER.shower

/** How heavy the shower is at a spot (xz), as `showerAt` in skyLife.ts has it. Needs `uWeather`. */
const SHOWER_AT = /* glsl */ `
  float showerAt(vec2 at) {
    return uWeather.y * smoothstep(${half.toFixed(1)}, ${(half * 0.45).toFixed(1)}, abs(dot(at, ${WIND_GLSL}) - uWeather.z));
  }
`

/**
 * Flakes fall through a box that travels with the visitor, but each one stays where it is in the world. Only the
 * first `uBase` of them fall on a quiet night; the rest come with a shower, where it stands, bigger and faster.
 */
export const FALL_VERT = /* glsl */ `
  uniform float uTime, uPixelRatio, uBase;
  uniform vec3 uBox;
  uniform vec2 uRun;
  uniform vec4 uWeather;
  attribute vec4 aSeed;
  attribute float aRank;
  varying float vAlpha;
  ${SHOWER_AT}
  void main() {
    vec3 p = aSeed.xyz * uBox;
    p.y -= uTime * (0.5 + aSeed.w * 0.5) + uRun.y * (0.6 + 0.4 * aSeed.w);
    p.xz += ${WIND_GLSL} * (uTime * 0.37 + uRun.x);
    p.x += sin(uTime * (0.5 + aSeed.w) + aSeed.x * 40.0) * 0.3;
    p.z += cos(uTime * 0.4 + aSeed.y * 30.0) * 0.3;
    p = mod(p - cameraPosition, uBox) - uBox * 0.5 + cameraPosition;
    float shower = showerAt(p.xz);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = aRank > uBase + (1.0 - uBase) * shower ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
    gl_PointSize = min(14.0, uPixelRatio * (13.0 + aSeed.w * 16.0) * (1.0 + 0.4 * shower) / max(0.8, -mv.z));
    vAlpha = (0.16 + aSeed.w * 0.4) * smoothstep(0.4, 1.6, -mv.z) * smoothstep(13.0, 8.0, -mv.z);
  }
`

/** Metres a sheet of the shower is wide; it stands as high as the cloud it hangs from */
const SHEET_WIDE = 1000

/**
 * A snow shower seen from outside it: a sheet of falling streaks across the wind, standing where the shower does
 * (`uOff` metres before or behind its middle) and as wide as anyone can see. Near the visitor it thins to nothing:
 * there the flakes themselves take over. 2 noise a pixel, 1 under `uThrift`.
 */
export const SHEET_VERT = /* glsl */ `
  uniform vec4 uWeather;
  uniform float uOff;
  varying vec3 vAt;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec2 wind = ${WIND_GLSL};
    vec2 across = vec2(-wind.y, wind.x);
    float side = dot(cameraPosition.xz, across) + (uv.x - 0.5) * ${SHEET_WIDE.toFixed(1)};
    vAt.xz = wind * (uWeather.z + uOff) + across * side;
    vAt.y = uv.y * ${(CLOUD_BASE + 12).toFixed(1)} - 12.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
  }
`

export const SHEET_FRAG = /* glsl */ `
  uniform float uTime, uThrift, uOff;
  uniform vec4 uWeather;
  uniform vec3 uAuroraTint;
  varying vec3 vAt;
  varying vec2 vUv;
  ${WIDE_NOISE}
  void main() {
    float side = dot(vAt.xz, vec2(${(-WIND[1]).toFixed(2)}, ${WIND[0].toFixed(2)}));
    // Streaks that fall and lean with the wind
    vec2 p = vec2(side + vAt.y * 0.35 + uOff * 1.7, vAt.y + uTime * 9.0);
    float streaks = noise(p * vec2(0.021, 0.0045));
    if (uThrift < 0.5) streaks = streaks * 0.62 + 0.38 * noise(p * vec2(0.075, 0.012) + 5.0);
    float a = smoothstep(0.22, 0.78, streaks) * smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x) * smoothstep(1.0, 0.8, vUv.y);
    a *= smoothstep(18.0, 80.0, distance(vAt, cameraPosition)) * min(1.0, uWeather.y * 1.4) * 0.6;
    gl_FragColor = vec4(vec3(0.060, 0.080, 0.110) + uAuroraTint * 0.035, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/**
 * Diamond dust: ice crystals that hang in still, clear air and flash when a face of one catches a lamp. They live
 * in a box round the nearest lamp, lit by the three nearest and faintly by the moon; what is too dim is not drawn.
 */
export const DUST_VERT = /* glsl */ `
  uniform float uTime, uPixelRatio;
  uniform vec3 uBox;
  uniform vec4 uWeather;
  uniform vec4 uLampAt[3];
  uniform vec3 uLampTint[3];
  attribute vec4 aSeed;
  varying vec3 vLight;
  void main() {
    vec3 p = aSeed.xyz * uBox;
    p.y -= uTime * 0.04 * (0.4 + aSeed.w);
    p.xz += 0.25 * vec2(sin(uTime * 0.11 + aSeed.y * 30.0), cos(uTime * 0.09 + aSeed.x * 30.0));
    // The box stands round the nearest lamp: that is where they are seen
    p = mod(p, uBox) - uBox * 0.5 + uLampAt[0].xyz;
    vec3 light = vec3(0.40, 0.52, 0.75) * 0.03;
    for (int i = 0; i < 3; i++) {
      vec3 to = uLampAt[i].xyz - p;
      light += uLampTint[i] * uLampAt[i].w / (1.0 + dot(to, to) * 0.18);
    }
    // Each turns in its own time, and for a moment is a mirror
    float glint = pow(0.5 + 0.5 * sin(uTime * (0.6 + 2.4 * aSeed.w) + aSeed.x * 80.0), 12.0);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vLight = light * (0.15 + 3.0 * glint) * uWeather.w * smoothstep(0.3, 1.2, -mv.z) * smoothstep(26.0, 14.0, -mv.z);
    gl_Position = dot(vLight, vec3(1.0)) < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
    gl_PointSize = clamp(uPixelRatio * (6.0 + 10.0 * glint) / max(0.6, -mv.z), 2.0, 7.0);
  }
`

export const DUST_FRAG = /* glsl */ `
  varying vec3 vLight;
  void main() {
    vec2 q = gl_PointCoord - 0.5;
    // A point with four short arms
    float spark = smoothstep(0.5, 0.0, length(q)) * (0.4 + 0.6 * smoothstep(0.12, 0.0, min(abs(q.x), abs(q.y))));
    gl_FragColor = vec4(vLight * spark * 2.2, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
