import { MOON } from '../sky'
import { CAVE_LIGHT, NOISE } from './iceCaveGlsl'

/** Crystals that glow from within: colour by their own note, brighter when struck, blazing when all sing */

export const CRYSTAL_VERT = /* glsl */ `
  attribute float aId; attribute float aLocal; attribute float aFace;
  varying vec3 vP; varying vec3 vN; varying float vId; varying float vLocal; varying float vFace; varying vec2 vUv;
  void main() {
    vP = position; vN = normal; vId = aId; vLocal = aLocal; vFace = aFace; vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export const CRYSTAL_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  varying vec3 vP; varying vec3 vN; varying float vId; varying float vLocal; varying float vFace; varying vec2 vUv;
  uniform sampler2D uFrost, uBumps;
  /* The pack's normal picture, laid on the surface without stored tangents (screen-space derivatives) */
  vec3 bumped(vec3 n) {
    vec3 dp1 = dFdx(vP), dp2 = dFdy(vP);
    vec2 duv1 = dFdx(vUv), duv2 = dFdy(vUv);
    vec3 t = cross(dp2, n) * duv1.x + cross(n, dp1) * duv2.x;
    vec3 b = cross(dp2, n) * duv1.y + cross(n, dp1) * duv2.y;
    float k = inversesqrt(max(dot(t, t), dot(b, b)) + 1e-12);
    vec3 m = texture2D(uBumps, vUv).xyz * 2. - 1.;
    return normalize(mat3(t * k, b * k, n) * vec3(m.xy * .8, m.z));
  }
  void main() {
    int id = int(vId + .5);
    vec3 col = uCol[id];
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    if (!gl_FrontFacing) n = -n;
    n = bumped(n);
    /* frost: the pack's own milky streaks, as brightness; clear where it is dark */
    float frost = dot(texture2D(uFrost, vUv).rgb, vec3(.3, .5, .2));
    float fl = flare(id), b = blaze();
    float pulse = .62 + .14 * sin(uTime * .9 + vId * 1.3) + .06 * sin(uTime * 2.3 + vId * 5.);
    float core = pow(max(dot(n, v), 0.), 1.1);
    vec3 pv = vP - v * .16;
    /* growth bands along the length, and a few hairline fractures: no squiggles */
    float band = .5 + .5 * sin(vP.y * 46. + 3. * vnoise(pv * 4.) + vId * 2.);
    float flaw = max(1. - abs(2. * vnoise(pv * vec3(9., 2.2, 9.) + vId * 7.) - 1.), band * .62);
    float cloud = mix(fbm(pv * 3.2 + vId), frost * 1.4, .65);
    float light = pulse + fl * 2.4 + b * 1.9;
    /* dense colour at the edges, a white-hot heart where you look straight through */
    /* the body is milky ice that only takes on the note's colour; the colour itself burns in the heart */
    vec3 ice = mix(vec3(.5, .68, .82), col, .35 + .45 * core + .4 * fl);
    vec3 c = mix(ice * .2, ice * 1.05, core) * light * (.8 + .4 * vFace) * (.7 + .6 * cloud);
    c += col * pow(core, 2.) * (.25 + fl * 1.2 + b * .8);
    c += mix(col, vec3(1.), .8) * pow(core, 5.) * (.22 + fl * 1.6 + b * 1.2) * (.6 + .4 * cloud);
    c += mix(col, vec3(1.), .75) * pow(flaw, 26.) * (.04 + fl * .5);
    c += mix(col, vec3(1.), .6) * pow(1. - core, 4.) * (.3 + fl * 1.4 + b * 1.1);
    c = mix(c, vec3(1.), smoothstep(.82, 1., vLocal) * (.08 + fl * .5 + b * .4));
    c *= (.5 + .7 * (.5 + .5 * dot(n, normalize(vec3(.3, 1., .2))))) * (.4 + .6 * smoothstep(0., .22, vLocal));
    /* each face catches the moon differently, and the foot goes dark and sandy */
    c *= .72 + .5 * vFace * (.5 + .5 * dot(n, normalize(vec3(-.4, .6, .5))));
    c = mix(c, col * .05 + vec3(.01), (1. - smoothstep(0., .12, vLocal)) * .6);
    c += col * pow(vLocal, 2.) * .25 * light;
    c += mix(col, vec3(.85, .93, 1.), .7) * pow(frost, 2.) * (.18 + fl * .6) * (.6 + .4 * pow(1. - core, 2.));
    c += vec3(.8, .9, 1.) * pow(max(dot(reflect(-v, n), vec3(${MOON.toArray().map((x) => x.toFixed(3)).join(',')})), 0.), 30.) * .5;
    c += caveLight(vP, n) * col * .12;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
