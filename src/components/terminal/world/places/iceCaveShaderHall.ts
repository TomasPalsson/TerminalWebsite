import { SCAN_PARS } from '../scans'
import { CZ, MOUTH, POOL } from './iceCaveLayout'
import { CAVE_LIGHT, NOISE } from './iceCaveGlsl'
import { GLACIER, GLOSS } from './iceCaveShaderIce'
import { POOL_CHUNK } from './iceCaveShaderWater'
import { KIND } from './stoneSurface'

/** The hall itself (ice over rock, floor) and the small stones in it: lit only by the cave's own light. CAVE_LOW is the cheaper way for a weak device. */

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

/** Photographed rock (scans.ts) laid on from three sides, at two sizes: xyz which way the surface leans, w how light it is */
const SCANNED = /* glsl */ `
  uniform sampler2D uScanRock, uScanSnow;
  ${SCAN_PARS}
  /* how the place being drawn changes from one pixel to the next: asked once, before anything is left out */
  vec3 acrossP, downP;
  vec4 scanned(vec3 p, vec3 n, float coarse, float fine) {
    vec3 side = scanSides(n), dx = acrossP, dy = downP;
    #ifdef CAVE_LOW
    return scanFrom(uScanRock, p / coarse, side, dx / coarse, dy / coarse) * 1.4;
    #else
    return scanFrom(uScanRock, p / coarse, side, dx / coarse, dy / coarse) + scanFrom(uScanRock, p / fine + .37, side, dx / fine, dy / fine) * .6;
    #endif
  }
`

export const HALL_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  ${OUTSIDE}
  ${POOL_CHUNK}
  ${SCANNED}
  varying vec3 vP; varying vec3 vN; varying vec2 vUv2; varying float vRidge;
  ${GLOSS}
  ${GLACIER}

  /* the mountain the ice lies against: the same basalt pipes as outside, wet at the foot, rimed higher up */
  vec3 rock(vec3 p, vec3 n, vec3 v) {
    float cx = p.x / 1.08 + .12 * sin(p.y * .6);
    float cell = floor(cx), fx = fract(cx) - .5;
    float seam = smoothstep(.36, .5, abs(fx));
    // Each pipe is faceted, and broken across here and there
    float joint = smoothstep(.04, 0., abs(fract(p.y * .9 + hash13(vec3(cell, 5., 2.))) - .5) - .47);
    vec4 seen = scanned(p, n, 1.5, .4);
    vec3 nr = normalize(n + vec3(clamp(fx * 5., -1., 1.) * .9, 0., 0.) * (1. - abs(n.x)) + seen.xyz * 1.3);
    vec3 c = vec3(.062, .066, .08) * (.55 + .9 * hash13(vec3(cell, 3., 1.))) * (1. - .85 * max(seam, joint)) * max(.25, 1. + seen.w * 1.1);
    float h = p.y - FLOOR;
    float wet = smoothstep(1.1, .1, h + (fbm(p * 2.1) - .5) * .8);
    // Rime takes to what stands proud of the stone and leaves its cracks dark
    float frost = smoothstep(.5, .75, fbm(p * 1.7 + 5.) + seen.w * .15) * (.25 + .75 * smoothstep(.2, 1.5, h)) * (.45 + .55 * smoothstep(-.25, .3, seen.w));
    vec3 lit = caveLight(p, nr) * 1.6 + outside(p, nr) + vec3(.02, .04, .07);
    vec3 stone = c * lit * 2.8 * (1. - .35 * wet) + gloss(p, nr, v, 40.) * (.03 + .3 * wet) * (1. - seam);
    return mix(stone, vec3(.5, .65, .8) * lit * .6 * (.8 + .4 * vnoise(p * 50.)) * max(.3, 1. + seen.w * 1.1), frost * .5) + c * .7;
  }

  /* the floor: dark gravel the ice ground out of the mountain, meltwater standing in it and running out to the mouth */
  vec3 ground(vec3 p, vec3 n, vec3 v) {
    vec4 seen = scanned(p, n, .9, .28);
    // Stones of every size, each its own grey
    vec3 g = p * 17.; vec3 id = floor(g); vec3 f = fract(g) - .5;
    float pebble = smoothstep(.5, .2, length(f.xz - (hash33(id).xz - .5) * .5)) * hash13(id + 9.);
    vec3 c = vec3(.034, .036, .042) * max(.2, 1. + seen.w * 1.3) * (.7 + .9 * pebble) + vec3(.02, .012, .008) * step(.8, hash13(id + 4.)) * pebble;
    // Water: round the pool, and in a thread that wanders from it to the way out
    float thread = abs(p.z - ${CZ.toFixed(2)} - .9 - .28 * sin(p.x * 1.3) - .12 * sin(p.x * 3.1 + 1.)) - .05 - .07 * vnoise(vec3(p.x * 2., 3., 1.));
    float run = (1. - smoothstep(0., .12, thread)) * step(p.x, ${POOL.x.toFixed(2)});
    float damp = exp(-pow(distance(p.xz, vec2(${POOL.x.toFixed(2)}, ${CZ.toFixed(2)})) * .42, 2.));
    float wet = clamp(max(run, smoothstep(.35, .7, damp + (fbm(p * 1.9 + 3.) - .5) * .9 - seen.w * .25)), 0., 1.);
    vec3 nw = normalize(mix(n + seen.xyz * 1.6, n + vec3(sin(p.x * 31. + uTime * 1.3) * .02 * run, 0., 0.), wet));
    float frost = smoothstep(.5, .72, fbm(p * 1.3 + 8.) + seen.w * .2) * (1. - wet);
    float drifted = smoothstep(${(MOUTH + 3.2).toFixed(2)}, ${(MOUTH + 0.2).toFixed(2)}, p.x + (fbm(p * 1.4) - .5) * 2.4) * (1. - wet);
    vec3 lit = caveLight(p, nw) * 1.5 + outside(p, nw) + vec3(.01, .02, .035);
    c = mix(c, vec3(.5, .62, .76) * (.85 + .3 * vnoise(p * 45.)), max(frost * .45, drifted * .9));
    float fr = pow(1. - max(dot(nw, v), 0.), 4.);
    vec3 shine = gloss(p, nw, v, 120.) * (.25 + .75 * fr) + vec3(.01, .06, .14) * (.3 + .7 * fr);
    float spark = step(.985, hash13(floor(p * 26.))) * pow(max(sin(uTime * 2. + hash13(floor(p * 26.) + 3.) * 40.), 0.), 6.) * (1. - wet);
    // Light off the pool plays on the wet gravel round it, and nowhere else
    vec3 play = damp > .02 ? vec3(.3, .6, .9) * caustic(p.xz * .4, uTime * .3) * damp * .25 : vec3(0.);
    return c * lit * 2.2 * (1. - .5 * wet) + shine * wet + play + vec3(.7, .9, 1.) * spark * .8 * length(lit);
  }

  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    float h = vP.y - FLOOR;
    float onFloor = smoothstep(.82, .95, n.y) * (1. - smoothstep(.12, .35, h));
    // One slow noise, asked for once: the ice's layers, its depth and its thin places all go by it
    float w = vnoise(vP * .33 + 2.);
    float line = .75 + 1.15 * hash13(vec3(floor(vP.x / 1.08), 7., 3.)) + .22 * vnoise(vec3(vUv2.x * .8, vUv2.y * .5, 1.7));
    // The ice ends on the rock in a ragged, dripping edge
    float edge = h - line + .12 * vnoise(vec3(vP.x * 7., vP.z * 7., 2.));
    float rockK = 1. - smoothstep(-.03, .03, edge);
    // Each surface is worked out only where it shows
    acrossP = dFdx(vP); downP = dFdy(vP);
    vec3 c = vec3(0.);
    if (onFloor < .999) {
      if (rockK < .999) {
        vec3 cup = cups(vUv2 + vec2(0., 3.));
        c += ice(vP, n, melted(n, cup), v, cup, w) * (1. - rockK);
      }
      if (rockK > .001) c += rock(vP, n, v) * rockK;
      c = (c + vec3(.3, .55, .8) * exp(-pow(edge * 9., 2.)) * .12) * (1. - onFloor);
    }
    float inPool = (1. - smoothstep(.96, 1., length((vP.xz - vec2(${POOL.x}, ${POOL.z})) / vec2(${POOL.a}, ${POOL.b})))) * onFloor;
    if (onFloor > .001 && inPool < .999) c += ground(vP, n, v) * onFloor * (1. - inPool);
    if (inPool > 0.) c += poolColour(vP) * inPool;
    c += ripples(vP) * (1. - rockK) * (1. - onFloor);
    float b = blaze();
    c = c * (1. + b * .3) + vec3(.3, .4, .7) * b * .03 * (1. - onFloor);
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const ROCK_VERT = /* glsl */ `
  attribute vec3 aLook;
  varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec3 vLook;
  void main() {
    vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color; vLook = aLook;
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }
`

/** The small things: scanned stones (aLook.z says so, xy where on rocks.glb's picture) glazed with ice, snow, the lantern's iron */
export const ROCK_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  ${OUTSIDE}
  ${SCANNED}
  ${GLOSS}
  uniform sampler2D uRocks;
  varying vec3 vP; varying vec3 vN; varying vec3 vC; varying vec3 vLook;
  void main() {
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    acrossP = dFdx(vP); downP = dFdy(vP);
    float white = smoothstep(.34, .6, min(vC.r, min(vC.g, vC.b)));
    float stone = step(${KIND.rock - 0.5}, vLook.z);
    vec4 seen = scanned(vP, n, .8, .22) * (1. - white);
    vec3 own = texture2D(uRocks, vLook.xy).rgb;
    vec3 base = mix(vC, mix(vec3(dot(own, vec3(.3, .55, .15))), own, .08) * vC * 4.5, stone) * max(.3, 1. + seen.w * 1.1);
    vec3 nr = normalize(n + seen.xyz * 1.3);
    // Rime on whatever faces up, and a skin of clear ice on the rest of each stone
    float snowy = smoothstep(.55, .9, n.y + seen.w * .2) * (.35 + .65 * fbm(vP * 4.));
    base = mix(base, vec3(.8, .88, .97) * (.9 + .2 * vnoise(vP * 50.)), max(snowy * .7, white * .3));
    vec3 lit = caveLight(vP, nr) * 1.7 + outside(vP, nr) * 1.4 + vec3(.012, .02, .035);
    vec3 c = base * lit * 2.2;
    float fr = pow(1. - max(dot(nr, v), 0.), 3.);
    c += vec3(.15, .35, .6) * fr * .15 * length(lit);
    c += gloss(vP, nr, v, 50.) * stone * (1. - snowy) * (.12 + .5 * fr);
    // The frame of the mouth is lit from within, blue, on whatever of it faces the hall
    vec3 within = vec3(${(MOUTH + 1.6).toFixed(2)}, FLOOR + 1.8, ${CZ.toFixed(2)}) - vP;
    c += (base + .01) * vec3(.12, .5, 1.) * max(dot(nr, normalize(within)), 0.) * smoothstep(${(MOUTH + 0.6).toFixed(2)}, ${(MOUTH - 0.2).toFixed(2)}, vP.x) * 5.;
    c *= 1. + blaze() * .7;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
