import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { SUN } from './spaceLayout'


const NOISE = /* glsl */ `
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm3(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return s;
  }
  // Craters, one or none a cell: a bowl, a soft raised rim, a size and a chance of their own. Overlaps add up.
  float craters(vec3 p, float chance) {
    vec3 i = floor(p), f = fract(p);
    float h = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(x, y, z);
      float seed = hash3(i + o + 19.3);
      if (seed > chance) continue;
      float r = 0.18 + 0.32 * fract(seed * 7.13);
      float d = length(o + vec3(hash3(i + o), hash3(i + o + 3.1), hash3(i + o + 7.7)) - f) / r;
      h += d < 1.0 ? (d * d - 1.0) * 0.7 : 0.0;
      h += 0.25 * exp(-pow((d - 1.0) / 0.22, 2.0));
    }
    return h;
  }
`

const SPHERE_VERTEX = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vNormalW;
  varying vec3 vView;
  varying vec3 vWorld;
  void main() {
    vLocal = normalize(position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    // From the sphere's own middle, not the world's: space is kilometres out, too far for fine screen derivatives
    vWorld = mat3(modelMatrix) * position;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

/** Iceland, on the Earth's own sphere: 64° north, turned to face the first shot */
export const ICELAND = new THREE.Vector3(-0.1, 0.9, 0.42).normalize()

/** Night lights, ice caps, clouds, a ring of aurora round the pole, a thin blue sky at the rim, and one green light */
export function earthMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: worldUniforms.uTime, uSun: { value: SUN }, uHome: { value: ICELAND } },
    vertexShader: SPHERE_VERTEX,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSun, uHome;
      varying vec3 vLocal, vNormalW, vView;
      ${NOISE}
      void main() {
        vec3 n = vLocal;
        float land = smoothstep(0.5, 0.54, fbm3(n * 2.4 + 3.0));
        float ice = smoothstep(0.95, 0.985, abs(n.y) + fbm3(n * 9.0) * 0.04);
        vec3 ground = mix(vec3(0.13, 0.2, 0.09), vec3(0.4, 0.34, 0.24), fbm3(n * 7.0));
        vec3 albedo = mix(vec3(0.015, 0.06, 0.14), ground, land);
        albedo = mix(albedo, vec3(0.7, 0.75, 0.8), ice);
        float clouds = smoothstep(0.52, 0.78, fbm3(n * 4.0 + vec3(uTime * 0.006, 0.0, uTime * 0.003)));
        float sun = dot(vNormalW, uSun);
        float day = smoothstep(-0.08, 0.3, sun);
        vec3 col = (albedo * 0.9 + clouds * 0.6) * day * max(sun, 0.0) + albedo * 0.015;
        float night = 1.0 - day;
        // Towns: sparse, clumped near coasts, warm
        float coast = smoothstep(0.5, 0.53, fbm3(n * 2.4 + 3.0)) * smoothstep(0.6, 0.53, fbm3(n * 2.4 + 3.0));
        float city = land * (1.0 - ice) * step(0.992 - coast * 0.02, hash3(floor(n * 260.0)));
        col += vec3(1.0, 0.7, 0.35) * city * night * 1.3 * (1.0 - clouds * 0.8);
        // Specular glint of the sun on open sea
        vec3 glint = normalize(uSun + vView);
        col += vec3(1.0, 0.9, 0.75) * pow(max(dot(vNormalW, glint), 0.0), 60.0) * (1.0 - land) * (1.0 - clouds) * 0.8 * day;
        // Aurora: a thin wavering oval round the pole, brighter in the dark
        float lon = atan(n.z, n.x);
        float wave = 0.015 * sin(lon * 3.0 + uTime * 0.2) + 0.008 * sin(lon * 11.0 - uTime * 0.5);
        float ring = exp(-pow((n.y - 0.93 - wave) / 0.01, 2.0)) + 0.5 * exp(-pow((n.y - 0.943 - wave) / 0.016, 2.0));
        float curtains = 0.4 + 0.6 * fbm3(vec3(lon * 6.0, uTime * 0.15, 0.0));
        col += vec3(0.2, 1.0, 0.55) * ring * curtains * (0.1 + night) * 0.8;
        // Home: a bright point, a soft glow, and a ring that keeps spreading out from it like a ping
        float d = distance(n, uHome);
        float ping = fract(uTime * 0.5);
        float home = smoothstep(0.01, 0.003, d) * 3.0 + exp(-d * 90.0) * 0.8
          + smoothstep(0.006, 0.0, abs(d - ping * 0.08)) * (1.0 - ping) * 1.5;
        col += vec3(0.3, 1.0, 0.55) * home;
        float rim = pow(1.0 - max(dot(vNormalW, vView), 0.0), 3.0);
        col += vec3(0.25, 0.5, 1.0) * rim * (0.15 + 1.2 * max(sun + 0.25, 0.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

/** A soft blue halo just outside the Earth, drawn from inside so it fades into space */
export function haloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN } },
    vertexShader: SPHERE_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      varying vec3 vLocal, vNormalW, vView;
      void main() {
        float edge = pow(max(dot(-vNormalW, vView), 0.0), 5.0);
        float lit = 0.2 + max(dot(-vNormalW, uSun) + 0.3, 0.0);
        gl_FragColor = vec4(vec3(0.3, 0.55, 1.0) * edge * lit, 1.0);
      }`,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}

/** Grey dust and craters at three sizes, lit by the sun and faintly by the Earth */
export function moonMaterial(earthward: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: SUN }, uEarth: { value: earthward } },
    vertexShader: SPHERE_VERTEX,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uEarth;
      varying vec3 vLocal, vNormalW, vView, vWorld;
      ${NOISE}
      // Few big craters, more small ones; each scale's depth goes with its size
      float crater(vec3 p, float scale) { return craters(p * scale, scale > 50.0 ? 0.45 : 0.3) * 8.0 / scale; }
      float shape(vec3 n) { return crater(n, 6.0) + crater(n, 22.0) + crater(n, 90.0); }
      float height(vec3 n) {
        // Small craters fade out where they would be smaller than a pixel, instead of fizzing
        float px = fwidth(n.x) + fwidth(n.y) + fwidth(n.z);
        float fine = 1.0 - smoothstep(0.08, 0.3, px * 400.0);
        float finer = 1.0 - smoothstep(0.08, 0.3, px * 90.0);
        return crater(n, 6.0) + crater(n, 22.0) + crater(n, 90.0) * finer + crater(n, 400.0) * fine;
      }
      void main() {
        vec3 n = vLocal;
        float h = height(n);
        // Bumps: the large craters' height a few centimetres either way along the ground (steady at any distance)
        vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0)));
        vec3 t2 = cross(n, t1);
        const float E = 0.0015;
        float h0 = shape(n);
        vec2 slope = vec2(shape(normalize(n + t1 * E)) - h0, shape(normalize(n + t2 * E)) - h0) / (E * 80.0) * 6.0;
        vec3 bumped = normalize(vNormalW - t1 * slope.x - t2 * slope.y);
        float maria = smoothstep(0.45, 0.6, fbm3(n * 1.6));
        vec3 albedo = mix(vec3(0.42, 0.41, 0.4), vec3(0.2, 0.2, 0.22), maria) * (0.88 + 0.24 * fbm3(n * 40.0)) * (1.0 + h * 0.3);
        float sun = max(dot(bumped, uSun), 0.0);
        float earth = max(dot(bumped, uEarth), 0.0) * 0.06;
        vec3 col = albedo * (sun * 1.5 + earth) + albedo * 0.01;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

/** Points of light of mixed size and warmth; the constellation stars are larger and green-white */
export function starMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: worldUniforms.uTime },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute vec3 aColor;
      varying vec3 vColor;
      uniform float uTime;
      void main() {
        vColor = aColor * (0.8 + 0.2 * sin(uTime * (1.0 + aSize) + position.x));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor * a * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
}
