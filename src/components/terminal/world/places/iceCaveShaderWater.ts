import { MOON } from '../sky'
import { APEX, APSE, BACK, DROPS, DROP_TIP, FALL_TIME, HALF, POOL } from './iceCaveLayout'
import { CAVE_LIGHT, NOISE } from './iceCaveGlsl'

/** Ice that is frozen water (the fall and the icicles), and water that is not (the pool, and the drops that feed it) */

const MOON_GLSL = `vec3(${MOON.toArray().map((v) => v.toFixed(4)).join(',')})`

export const ICE_VERT = /* glsl */ `
  attribute float aThick; attribute float aKind; attribute float aSeed;
  varying vec3 vP; varying vec3 vN; varying float vThick; varying float vKind; varying float vSeed;
  void main() {
    vP = position; vN = normal; vThick = aThick; vKind = aKind; vSeed = aSeed;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export const ICE_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  uniform vec3 uAuroraTint;
  varying vec3 vP; varying vec3 vN; varying float vThick; varying float vKind; varying float vSeed;

  /* the thread of water still running: dark, quick, with light riding on it */
  vec3 thread(vec3 v) {
    float s = vnoise(vec3(vP.z * 90., vP.y * 1.3 + uTime * 2.6, 1.));
    float s2 = vnoise(vec3(vP.z * 160., vP.y * 3. + uTime * 4.1, 7.));
    vec3 c = vec3(.01, .035, .07) + vec3(.4, .7, 1.) * pow(s, 3.) * 1.5 + vec3(1.) * pow(s2, 5.) * 1.1;
    return c;
  }

  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    if (!gl_FrontFacing) n = -n;
    if (vKind < .5 && vThick < .012) discard;
    vec3 c;
    if (vKind > .5) {
      c = thread(v);
    } else {
      float th = clamp(vThick + .15 + .3 * (fbm(vP * 1.7 + vSeed) - .5), 0., 1.);
      vec3 pale = vec3(.22, .46, .7), deep = vec3(.004, .05, .22);
      c = mix(pale, deep, smoothstep(.05, .8, th));
      vec3 pv = vP - v * (.12 + .32 * th);
      float c1 = 1. - abs(2. * vnoise(pv * vec3(2.4, .9, 2.4) + 3.) - 1.);
      float c2 = 1. - abs(2. * vnoise(pv * vec3(6., 2.4, 6.) + 9.) - 1.);
      float crack = smoothstep(.94, 1., c1) * .35 + smoothstep(.96, 1., c2) * .2;
      c = mix(c, vec3(.7, .9, 1.), crack * (.25 + .5 * th));
      float breathe = .5 + .5 * sin(uTime * .35 + vP.y * .5 + vSeed * 6.);
            float sky = .5 + .5 * n.y;
      c = c * (.3 + .6 * sky) + uAuroraTint * .25 * (.4 + sky) * (1. - th * .6);
      c += vec3(.02, .22, .5) * pow(th, 1.5) * (.35 + .35 * breathe) * (.5 + .8 * fbm(pv * 1.4 + uTime * .02));
      c += vec3(.5, .75, 1.) * pow(max(dot(reflect(-v, n), ${MOON_GLSL}), 0.), 36.) * .8;
    }
    float fr = pow(1. - max(dot(n, v), 0.), 3.);
    c += (vec3(.28, .5, .85) * .28 + uAuroraTint * .4) * fr * (vKind > .5 ? .2 : 1.);
    vec3 cell = floor(vP * 30.);
    float gh = hash13(cell);
    c += vec3(.8, .95, 1.) * step(.99, gh) * pow(max(sin(uTime * (1.2 + gh * 2.) + gh * 70.), 0.), 10.) * 2.4 * (1. - vKind);
    c += crystalLight(vP, n) * vec3(.5, .8, 1.) * .35;
    c *= 1. + blaze() * .6;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const DROP_COUNT = DROPS.length

/** The pool mirrors: rays are bounced off it and walked up to the vault, where they meet ice, crystals and the lamp. Needs NOISE and CAVE_LIGHT before it. */
export const POOL_CHUNK = /* glsl */ `
  uniform vec4 uDrop[${DROP_COUNT}];
  const float HALF = ${HALF.toFixed(2)}; const float APEX = ${APEX.toFixed(2)};
  const float BACK = ${BACK.toFixed(2)}; const float APSE = ${APSE.toFixed(2)};

  float ceilingAt(vec3 p) {
    float k = p.x < BACK - APSE ? 1. : sqrt(max(.0004, 1. - pow((p.x - (BACK - APSE)) / APSE, 2.)));
    float zp = abs(p.z - ${POOL.z.toFixed(3)}) / (HALF * k);
    if (zp >= 1.) return -1.;
    return FLOOR + .03 + APEX * k * pow(1. - pow(zp, 2.6), 1. / 2.6);
  }

  /* slope of the water's surface: rings from each drop and each struck crystal */
  vec2 slope(vec2 xz) {
    vec2 g = vec2(0.);
    for (int i = 0; i < ${DROP_COUNT}; i++) {
      float age = mod(uTime + uDrop[i].w, uDrop[i].z);
      vec2 d = xz - uDrop[i].xy; float r = length(d) + 1e-4;
      float a = (r - age * .55) * 24.;
      g += d / r * cos(a) * 24. * exp(-age * 1.1) * exp(-a * a * .004) * .0035 / (1. + r * 3.);
    }
    for (int i = 0; i < 7; i++) {
      float age = uTime - uHit[i];
      if (age < 0. || age > 6.) continue;
      vec2 d = xz - uCry[i].xz; float r = length(d) + 1e-4;
      float a = (r - age * 1.4) * 14.;
      g += d / r * cos(a) * 14. * exp(-age * .8) * exp(-a * a * .01) * .0045 / (1. + r * 1.5);
    }
    return g;
  }

  vec3 vaultColour(vec3 p) {
    float depth = fbm(p * 1.3 + 2.);
    vec3 c = mix(vec3(.012, .08, .22), vec3(.05, .3, .56), depth);
    c += vec3(.45, .75, .95) * .1;
    c += vec3(.3, .72, 1.) * caustic(p.xz * .5, uTime * .3) * .8;
    c += crystalLight(p, vec3(0., -1., 0.)) * vec3(.5, .8, 1.) * .5;
    c += ripples(p) * .8;
    return c;
  }

  vec3 poolColour(vec3 vP) {
    vec3 v = normalize(vP - cameraPosition);
    vec2 s = slope(vP.xz);
    vec3 n = normalize(vec3(-s.x, 1., -s.y));
    vec3 r = reflect(v, n);
    // Walk the reflected ray up to the vault
    vec3 p = vP; float t = 0.;
    for (int i = 0; i < 14; i++) {
      t += .4;
      p = vP + r * t;
      if (p.y > ceilingAt(p) || ceilingAt(p) < 0.) break;
    }
    // Narrow the last step down so the hit is smooth, not banded
    float lo = t - .4, hi = t;
    for (int i = 0; i < 5; i++) {
      float mid = .5 * (lo + hi); vec3 q = vP + r * mid;
      if (q.y > ceilingAt(q) || ceilingAt(q) < 0.) hi = mid; else lo = mid;
    }
    p = vP + r * hi;
    vec3 c = ceilingAt(p) < 0. ? vec3(.012, .02, .03) + crystalLight(p, vec3(0., 1., 0.)) * .7 + lampLight(p, vec3(0., 1., 0.)) * .25 : vaultColour(p);
    float fr = pow(1. - max(dot(-v, n), 0.), 3.);
    c *= .16 + .5 * fr;
    // The crystals and the lamp, seen in the water: three points up each one's length
    for (int i = 0; i < 7; i++) {
      float lit = .35 + flare(i) * 3. + blaze() * 2.;
      for (int k = 0; k < 3; k++) {
        vec3 d = uCry[i].xyz + vec3(0., (float(k) - 1.) * uCry[i].w * .8, 0.) - vP; float along = max(dot(d, r), 0.);
        float miss = length(d - r * along);
        c += uCol[i] * lit * 1.1 * exp(-pow(miss / (.2 + flare(i) * .08), 2.)) * smoothstep(0., .6, along);
      }
    }
    vec3 ld = uLamp - vP; float la = max(dot(ld, r), 0.);
    c += vec3(1., .55, .22) * 3. * lampFlicker() * exp(-pow(length(ld - r * la) / .13, 2.));
    c += vec3(.002, .006, .012);
    return c * (1. + blaze() * .6);
  }
`

export const POINTS_VERT = /* glsl */ `
  attribute float aKind; attribute float aSeed;
  uniform float uTime; uniform float uScale; uniform vec4 uDrop[${DROP_COUNT}];
  varying float vKind; varying float vAlpha;
  void main() {
    vec3 p = position; float size = 1.; float alpha = 1.;
    if (aKind < .5) {
      vec4 d = uDrop[int(aSeed + .5)];
      float age = mod(uTime + d.w, d.z);
      float fall = d.z - ${FALL_TIME.toFixed(3)};
      float tip = ${DROP_TIP.toFixed(3)};
      if (age < fall) { size = .5 + .5 * smoothstep(0., fall, age); } else { float f = age - fall; p.y = tip - 4.9 * f * f; size = .7; }
      p.y = min(p.y, tip + .0);
      alpha = .9;
    } else if (aKind < 1.5) {
      size = 1. + .08 * sin(uTime * 9. + aSeed) + .05 * sin(uTime * 23.);
    } else {
      p += vec3(sin(uTime * .13 + aSeed * 40.), sin(uTime * .21 + aSeed * 17.) * .5, cos(uTime * .11 + aSeed * 23.)) * .45;
      alpha = pow(max(sin(uTime * (.6 + aSeed) + aSeed * 90.), 0.), 4.) * .8;
    }
    vKind = aKind; vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    float base = aKind < .5 ? .012 : aKind < 1.5 ? .5 : .012;
    gl_PointSize = max(2., size * base * uScale / -mv.z);
  }
`

export const POINTS_FRAG = /* glsl */ `
  varying float vKind; varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    if (d > 1.) discard;
    float soft = pow(1. - d, vKind > .5 && vKind < 1.5 ? 2.4 : 1.6);
    vec3 col = vKind < .5 ? vec3(.7, .9, 1.) * 2. : vKind < 1.5 ? vec3(1., .62, .26) * 2.6 : vec3(.7, .9, 1.) * 1.6;
    gl_FragColor = vec4(col * soft * vAlpha, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
