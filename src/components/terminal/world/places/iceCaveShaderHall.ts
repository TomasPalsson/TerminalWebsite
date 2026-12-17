import { CZ, MOUTH, POOL } from './iceCaveLayout'
import { CAVE_LIGHT, NOISE } from './iceCaveGlsl'
import { POOL_CHUNK } from './iceCaveShaderWater'

/** The hall itself (ice over rock, floor) and the small stones in it: lit only by the cave's own light */

const OUTSIDE = /* glsl */ `
  uniform vec3 uAuroraTint;
  /* open sky at the mouth, and none deeper in */
  vec3 outside(vec3 p, vec3 n) {
    float k = smoothstep(${MOUTH.toFixed(2)} + .6, ${MOUTH.toFixed(2)} - 1.4, p.x);
    return (vec3(.05, .075, .13) + uAuroraTint * .12) * (.35 + .65 * (.5 + .5 * n.y)) * k;
  }
`

export const HALL_VERT = /* glsl */ `
  attribute float aRidge;
  varying vec3 vP; varying vec3 vN; varying vec2 vUv2; varying float vRidge;
  void main() {
    vP = position; vN = normal; vUv2 = uv; vRidge = aRidge;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export const HALL_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  ${OUTSIDE}
  ${POOL_CHUNK}
  varying vec3 vP; varying vec3 vN; varying vec2 vUv2; varying float vRidge;

  /* bubbles trapped in the ice, each a ring with a bright rim */
  float bubbles(vec3 p) {
    vec3 g = p * 6.5, id = floor(g), f = fract(g) - .5;
    float h = hash13(id);
    float r = .05 + .11 * h, d = length(f - (hash33(id) - .5) * .5);
    return step(.62, h) * (smoothstep(r, r * .7, d) * .35 + smoothstep(r * 1.2, r, d) * smoothstep(r * .6, r, d));
  }

  /* veins of black ash frozen in: thin, ragged, a little way under the surface */
  float veins(vec3 p) {
    vec3 w = p * .55 + vec3(vnoise(p * 1.3), vnoise(p * 1.3 + 4.), vnoise(p * 1.3 + 9.)) * 1.1;
    float v = abs(vnoise(w) - .5);
    return (1. - smoothstep(0., .02, v)) * smoothstep(.3, .5, fbm(p * .4 + 11.));
  }

  /* scallops: the dimples ice melts into, ridges sharp between them; x is the ridge, y the dimple's depth */
  vec3 scallops(vec2 uv, float size) {
    vec2 g = uv / size, i = floor(g), f = fract(g);
    float d1 = 9., d2 = 9., hid = 0.;
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) {
      vec2 o = vec2(float(a), float(b)), id = i + o;
      vec2 h = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453);
      vec2 pt = o + h - f;
      float d = dot(pt, pt);
      if (d < d1) { d2 = d1; d1 = d; hid = h.x; } else if (d < d2) d2 = d;
    }
    d1 = sqrt(d1); d2 = sqrt(d2);
    return vec3(1. - smoothstep(0., .22, d2 - d1), d1, hid);
  }

  /* the surface's own relief turned into a shading normal */
  vec3 bump(vec3 n, float h) {
    vec3 dpx = dFdx(vP), dpy = dFdy(vP);
    vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
    float det = dot(dpx, r1);
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * .6);
  }

  vec3 ice(vec3 p, vec3 n, vec3 v) {
    vec3 big = scallops(vUv2 + vec2(0., 3.), .85), fine = scallops(vUv2 * 1.1, .34);
    vec3 sc = vec3(max(big.x, fine.x * .55), mix(big.y, fine.y, .35), big.z);
    n = bump(n, -(sc.x * .5 + sc.y * .3) * .07 * smoothstep(1.4, 2.2, p.y - FLOOR));
    vec3 deep = vec3(.004, .035, .14), mid = vec3(.02, .16, .4), pale = vec3(.4, .74, .92);
    vec3 pv = p - v * .1;
    float depth = fbm(pv * 1.3 + 2.);
    vec3 c = mix(deep, mid, depth * 1.2);
    float sky = pow(clamp(.5 - n.y * .5, 0., 1.), 1.4);
    c += pale * (.02 + .1 * sky) * (1. - sc.x * .5);
    c += pale * smoothstep(.5, 1., sc.x) * .16 * (.4 + .6 * sky);
    /* where moonlight comes through thin ice the roof glows */
    float moonlit = smoothstep(.42, .85, fbm(vec3(vUv2.x * .33, vUv2.y * .3, .7)));
    c += vec3(.12, .42, .62) * moonlit * (.25 + .75 * sky) * (1. - sc.x * .4) * (.6 + .9 * (1. - smoothstep(0., .3, sc.y)));
    c *= (.7 + .5 * sc.z) * (.88 + .12 * (1. - sc.x));
    float cs = caustic(vUv2 * .5, uTime * .3) + .5 * caustic(vUv2 * .83 + 3., uTime * .22 + 2.);
    cs *= .6 + .8 * (1. - sc.x);
    c += vec3(.25, .65, 1.) * cs * (.08 + .22 * sky);
    
    c += vec3(.5, .8, 1.) * bubbles(pv) * .3;
    c = mix(c, vec3(.003, .004, .008), veins(pv) * .8);
    float fr = pow(1. - max(dot(n, v), 0.), 3.);
    c += vec3(.12, .32, .6) * fr * .45;
    /* deeper in, the roof is darker: only patches of it let the moon through */
    c *= .62 + .38 * smoothstep(${MOUTH.toFixed(2)} + 4., ${MOUTH.toFixed(2)} + .5, p.x) + .3 * moonlit;
    c += crystalLight(p, n) * vec3(.45, .8, 1.) * .4 + lampLight(p, n) * vec3(.3, .32, .35) * .4;
    return c;
  }

  vec3 rock(vec3 p, vec3 n, vec3 v) {
    float cx = p.x / 1.08 + .12 * sin(p.y * .6);
    float cell = floor(cx), fx = fract(cx) - .5;
    float seam = smoothstep(.38, .5, abs(fx));
    /* each pipe is faceted: its two sloping faces and the groove between pipes */
    vec3 nr = normalize(n + vec3(clamp(fx * 5., -1., 1.) * 1.1, 0., 0.) * (1. - abs(n.x)));
    vec3 c = vec3(.05, .058, .075) * (.4 + 1.3 * hash13(vec3(cell, 3., 1.))) * (1. - .9 * seam) * (.6 + .6 * fbm(p * 3.));
    float frost = smoothstep(.55, .78, fbm(p * 1.7 + 5.)) * (.3 + .7 * smoothstep(1.4, .1, p.y - FLOOR));
    vec3 lit = caveLight(p, nr) * 1.6 + outside(p, nr) + vec3(.01, .018, .03);
    return mix(c * lit * 2.6, vec3(.5, .65, .8) * lit * .55, frost) + c * .5;
  }

  vec3 ground(vec3 p, vec3 n, vec3 v) {
    float fr = smoothstep(.45, .7, fbm(p * 1.3 + 8.));
    vec3 c = mix(vec3(.05, .055, .065) * (.5 + fbm(p * 5.)), vec3(.5, .62, .76), fr * .55);
    float pool = exp(-pow(distance(p.xz, vec2(75.85, ${CZ.toFixed(2)})) * .5, 2.));
    vec3 lit = caveLight(p, n) * 1.5 + outside(p, n) + vec3(.01, .02, .035);
    float spark = step(.985, hash13(floor(p * 26.))) * pow(max(sin(uTime * 2. + hash13(floor(p * 26.) + 3.) * 40.), 0.), 6.);
    return c * lit * 2. + vec3(.3, .6, .9) * caustic(p.xz * .4, uTime * .3) * pool * .3 + vec3(.7, .9, 1.) * spark * .8 * length(lit);
  }

  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    float h = vP.y - FLOOR;
    float onFloor = smoothstep(.82, .95, n.y) * (1. - smoothstep(.12, .35, h));
    float line = .75 + 1.15 * hash13(vec3(floor(vP.x / 1.08), 7., 3.)) + .25 * fbm(vec3(vUv2.x * .8, vUv2.y * .5, 1.7));
    float rockK = 1. - smoothstep(line - .12, line + .12, h);
    vec3 c = mix(ice(vP, n, v), rock(vP, n, v), rockK);
    c += vec3(.35, .6, .85) * exp(-pow((h - line) * 7., 2.)) * .22 * (1. - onFloor);
    c = mix(c, ground(vP, n, v), onFloor);
    float inPool = (1. - smoothstep(.96, 1., length((vP.xz - vec2(${POOL.x}, ${POOL.z})) / vec2(${POOL.a}, ${POOL.b})))) * onFloor;
    if (inPool > 0.) c = mix(c, poolColour(vP), inPool);
    c += ripples(vP) * (1. - rockK) * (1. - onFloor);
    float b = blaze();
    c = c * (1. + b * .3) + vec3(.3, .4, .7) * b * .03 * (1. - onFloor);
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const ROCK_VERT = /* glsl */ `
  varying vec3 vP; varying vec3 vN; varying vec3 vC;
  void main() {
    vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }
`

export const ROCK_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  ${OUTSIDE}
  varying vec3 vP; varying vec3 vN; varying vec3 vC;
  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    float snowy = smoothstep(.65, .95, n.y) * (.35 + .65 * fbm(vP * 4.));
    /* rime and grit break up the smooth tube of the arch */
    float grit = fbm(vP * 14.) * 1.3 + .4;
    vec3 base = mix(vC, vec3(.8, .88, .97), snowy * .55) * (.62 + .5 * grit);
    vec3 lit = caveLight(vP, n) * 1.7 + outside(vP, n) * 1.4 + vec3(.012, .02, .035);
    vec3 c = base * lit * 2.2;
    c += vec3(.15, .35, .6) * pow(1. - max(dot(n, v), 0.), 3.) * .15 * length(lit);
    c *= 1. + blaze() * .7;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
