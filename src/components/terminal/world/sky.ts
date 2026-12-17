import * as THREE from 'three'
import { SKY_LIB, WIDE_NOISE } from '../skyShaders'

/** Where the moon stands: east of the fjord, a third of the way up */
export const MOON = new THREE.Vector3(0.62, 0.52, -0.58).normalize()

/** Sky, stars and far mountains all the way round; shared by the dome and everything that mirrors it */
export const WORLD_SKY = /* glsl */ `
  #define WORLD
  ${WIDE_NOISE}
  ${SKY_LIB}
  uniform float uStorm;
  const vec3 MOON = vec3(${MOON.toArray().map((v) => v.toFixed(5)).join(',')});

  vec3 moonlight(vec3 d) {
    float c = dot(d, MOON);
    float disc = smoothstep(0.99978, 0.99984, c);
    // Seas on its face
    float seas = 0.72 + 0.28 * noise(d.xy * 260.0) * noise(d.yx * 140.0 + 5.0) * 2.0;
    return vec3(0.95, 0.97, 1.0) * disc * seas * 3.2 + vec3(0.30, 0.42, 0.60) * (pow(max(c, 0.0), 900.0) * 0.55 + pow(max(c, 0.0), 60.0) * 0.10);
  }

  /** A faint river of stars from one horizon to the other */
  vec3 milkyWay(vec3 d) {
    float across = dot(d, normalize(vec3(0.75, 0.25, 0.6)));
    vec2 p = vec2(atan(d.y, d.x) * 3.0, across * 7.0);
    float band = exp(-across * across * 16.0);
    float dust = fbm(p * 2.2 + 3.0);
    return (vec3(0.30, 0.34, 0.50) * smoothstep(0.25, 0.8, fbm(p * 1.4)) + vec3(0.22, 0.14, 0.20) * dust) * band * 0.085 * (1.2 - dust);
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

  vec3 heavens(vec3 d) {
    float az = atan(d.x, -d.z);
    float el = asin(clamp(d.y, -1.0, 1.0));
    vec3 col = scene(az, max(el, 0.0));
    float open = smoothstep(0.04, 0.22, el);
    col += (moonlight(d) + milkyWay(d) + meteors(az, el)) * open;
    // The foot of the mountains sinks in mist over the water
    return mix(col, hazeColor(az), smoothstep(0.03, 0.0, el));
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

export const WATER_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/** The fjord: mirrors the sky in ripples fixed to the water, with ice and foam where the land height says it is shallow */
export const WATER_FRAG = /* glsl */ `
  uniform sampler2D uLand;
  uniform float uLandSize;
  uniform vec4 uLamps[4];
  uniform vec3 uLampColors[4];
  varying vec3 vWorld;
  ${WORLD_SKY}

  float swell(vec2 p) {
    return noise(p * 0.55 + vec2(uTime * 0.22, uTime * 0.13)) + 0.5 * noise(p * 1.7 - vec2(uTime * 0.31, 0.0)) + 0.22 * noise(p * 4.6 + vec2(0.0, uTime * 0.55));
  }

  void main() {
    vec3 ray = vWorld - cameraPosition;
    float dist = length(ray);
    ray /= dist;
    vec2 p = vWorld.xz;
    float e = 0.12 + dist * 0.004;
    float here = swell(p);
    // Flattens with distance, or the far water would boil
    float rough = 0.16 / (1.0 + dist * 0.045);
    vec3 n = normalize(vec3((here - swell(p + vec2(e, 0.0))) / e * rough, 1.0, (here - swell(p + vec2(0.0, e))) / e * rough));
    vec3 r = reflect(ray, n);
    r.y = abs(r.y) + 0.004;
    float fresnel = 0.06 + 0.94 * pow(1.0 - max(dot(-ray, n), 0.0), 4.0);
    vec3 col = heavens(normalize(r)) * fresnel + vec3(0.001, 0.007, 0.011);
    for (int i = 0; i < 4; i++) {
      // A lamp's reflection, drawn out towards the viewer
      vec3 to = normalize(uLamps[i].xyz - vWorld);
      col += uLampColors[i] * uLamps[i].w * pow(max(dot(r, to), 0.0), 260.0) * 2.4;
    }
    float land = texture2D(uLand, p / uLandSize + 0.5).r;
    float depth = vWorld.y - land;
    float lap = sin(uTime * 0.7 + p.x * 0.35) * 0.12;
    float foam = smoothstep(0.34, 0.05, abs(depth - 0.16 + lap * 0.6)) * smoothstep(0.35, 0.65, noise(p * 2.3 + uTime * 0.12));
    float ice = smoothstep(0.56, 0.60, fbm(p * 0.35 + 2.0)) * smoothstep(3.4, 1.2, depth);
    vec3 sheen = hazeColor(0.0) * 2.2 + vec3(0.05, 0.075, 0.10);
    col = mix(col, sheen * (0.8 + 0.4 * noise(p * 3.0)), clamp(ice * 0.85 + foam * 0.7, 0.0, 1.0));
    col = mix(col, hazeColor(atan(ray.x, -ray.z)), 1.0 - exp(-pow(dist / 260.0, 2.0)));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
