import { CRYSTALS, DROPS, FALL_TIME, FLOOR } from './iceCaveLayout'

/** GLSL the cave's materials share: noise, and the light that crystals, lamp and the blaze throw about */

export const NOISE = /* glsl */ `
  float hash13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  float vnoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { return .5 * vnoise(p) + .25 * vnoise(p * 2.03 + 7.1) + .125 * vnoise(p * 4.1 + 3.7); }
  /* light that wanders over the ice: four layers of warped waves */
  float caustic(vec2 uv, float t) {
    vec2 p = mod(uv * 6.2831853, 6.2831853) - 250., i = p;
    float c = 1.;
    for (int n = 0; n < 4; n++) {
      float k = t * (1. - 3.5 / float(n + 1));
      i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x));
      c += 1. / length(vec2(p.x / (sin(i.x + k) / .005), p.y / (cos(i.y + k) / .005)));
    }
    c /= 4.; c = 1.17 - pow(c, 1.4);
    return pow(abs(c), 6.);
  }
`

/** Everything about the seven crystals as GLSL: how bright each is, its colour, the ripple it sent out */
export const CAVE_LIGHT = /* glsl */ `
  uniform float uTime;
  uniform float uHit[7];
  uniform vec3 uCol[7];
  uniform vec4 uCry[7];
  uniform float uBlazeAt;
  uniform vec3 uLamp;
  const float FLOOR = ${FLOOR.toFixed(3)};

  float blaze() {
    float b = uTime - uBlazeAt;
    return b < 0. ? 0. : smoothstep(0., .6, b) * exp(-max(b - 4.5, 0.) * .2);
  }
  float flare(int i) { float a = uTime - uHit[i]; return a < 0. ? 0. : exp(-a * .6) * smoothstep(0., .05, a); }
  float lampFlicker() { return .88 + .08 * sin(uTime * 7.3) * sin(uTime * 3.1 + 1.) + .04 * sin(uTime * 19.); }

  vec3 lampLight(vec3 p, vec3 n) {
    vec3 lv = uLamp - p; float ld = length(lv);
    return vec3(1., .5, .2) * 2.8 * lampFlicker() * max(dot(n, lv / ld), 0.) / (1. + ld * ld * .8);
  }

  /* what the crystals throw, each in its own colour, and a cold hush from the ice */
  vec3 crystalLight(vec3 p, vec3 n) {
    vec3 c = vec3(.02, .05, .085) * (.6 + .4 * n.y);
    float b = blaze();
    for (int i = 0; i < 7; i++) {
      vec3 d = uCry[i].xyz - p; float dd = dot(d, d);
      float glow = .13 + .04 * sin(uTime * .7 + float(i) * 1.7) + flare(i) * 2.6 + b * 1.1;
      c += uCol[i] * glow * (.55 + .45 * max(dot(n, normalize(d)), 0.)) / (1. + dd * .75);
    }
    return c;
  }

  vec3 caveLight(vec3 p, vec3 n) { return crystalLight(p, n) + lampLight(p, n); }

  /* rings of light that leave a struck crystal and run across the ceiling */
  vec3 ripples(vec3 p) {
    vec3 c = vec3(0.);
    for (int i = 0; i < 7; i++) {
      float a = uTime - uHit[i];
      if (a < 0. || a > 9.) continue;
      float front = a * 3.8;
      float d = distance(p, uCry[i].xyz);
      float r = exp(-pow((d - front) * 1.7, 2.)) * exp(-a * .42);
      c += uCol[i] * r * 1.7 + uCol[i] * exp(-pow((d - front * .6) * 2.6, 2.)) * exp(-a * .7) * .5 + uCol[i] * exp(-d * d * .12) * exp(-a * 1.2) * .4;
    }
    return c;
  }
`

export const CRYSTAL_ARRAYS = {
  uHit: { value: new Float32Array(CRYSTALS.length).fill(-999) },
  uBlazeAt: { value: -999 },
}

/** Drops, as the shader needs them: x, z, period, offset */
export const DROP_ARRAY = DROPS.map((d) => [d.x, d.z, d.period, d.offset] as const)
export const FALL_SECONDS = FALL_TIME
