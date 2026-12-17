import { MOON } from '../sky'
import { CAVE_LIGHT, NOISE } from './iceCaveGlsl'

/** Crystals that glow from within: colour by their own note, brighter when struck, blazing when all sing */

export const CRYSTAL_VERT = /* glsl */ `
  attribute float aId; attribute float aLocal; attribute float aFace;
  varying vec3 vP; varying vec3 vN; varying float vId; varying float vLocal; varying float vFace;
  void main() {
    vP = position; vN = normal; vId = aId; vLocal = aLocal; vFace = aFace;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export const CRYSTAL_FRAG = /* glsl */ `
  ${NOISE}
  ${CAVE_LIGHT}
  varying vec3 vP; varying vec3 vN; varying float vId; varying float vLocal; varying float vFace;
  void main() {
    int id = int(vId + .5);
    vec3 col = uCol[id];
    vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
    if (!gl_FrontFacing) n = -n;
    float fl = flare(id), b = blaze();
    float pulse = .62 + .14 * sin(uTime * .9 + vId * 1.3) + .06 * sin(uTime * 2.3 + vId * 5.);
    float core = pow(max(dot(n, v), 0.), 1.1);
    vec3 pv = vP - v * .16;
    /* growth bands along the length, and a few hairline fractures: no squiggles */
    float band = .5 + .5 * sin(vP.y * 46. + 3. * vnoise(pv * 4.) + vId * 2.);
    float flaw = max(1. - abs(2. * vnoise(pv * vec3(9., 2.2, 9.) + vId * 7.) - 1.), band * .62);
    float cloud = fbm(pv * 3.2 + vId);
    float light = pulse + fl * 2.4 + b * 1.9;
    /* dense colour at the edges, a white-hot heart where you look straight through */
    vec3 c = mix(col * .22, col * 1.3, core) * light * (.8 + .4 * vFace) * (.7 + .6 * cloud);
    c += mix(col, vec3(1.), .8) * pow(core, 5.) * (.22 + fl * 1.6 + b * 1.2) * (.6 + .4 * cloud);
    c += mix(col, vec3(1.), .75) * pow(flaw, 26.) * (.16 + fl * 1.5);
    c += mix(col, vec3(1.), .6) * pow(1. - core, 4.) * (.3 + fl * 1.4 + b * 1.1);
    c = mix(c, vec3(1.), smoothstep(.82, 1., vLocal) * (.08 + fl * .5 + b * .4));
    c *= (.5 + .7 * (.5 + .5 * dot(n, normalize(vec3(.3, 1., .2))))) * (.4 + .6 * smoothstep(0., .22, vLocal));
    /* each face catches the moon differently, and the foot goes dark and sandy */
    c *= .72 + .5 * vFace * (.5 + .5 * dot(n, normalize(vec3(-.4, .6, .5))));
    c = mix(c, col * .05 + vec3(.01), (1. - smoothstep(0., .12, vLocal)) * .6);
    c += col * pow(vLocal, 2.) * .25 * light;
    c += vec3(.8, .9, 1.) * pow(max(dot(reflect(-v, n), vec3(${MOON.toArray().map((x) => x.toFixed(3)).join(',')})), 0.), 30.) * .5;
    c += caveLight(vP, n) * col * .12;
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
