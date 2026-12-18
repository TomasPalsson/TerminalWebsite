import { MOUTH } from './iceCaveLayout'

/**
 * Glacier ice, as the hall's walls and roof are made of it: old snow pressed clear and blue, laid down in bands and
 * tilted since, melted into cups by the air that moves through the cave, wet, and frosted where the cold gets in.
 * Needs NOISE, CAVE_LIGHT, GLOSS and the hall's `acrossP`, `downP` before it, and the hall's own varyings (vUv2 runs along the hall and round its arch).
 */
export const GLACIER = /* glsl */ `
  /* the layers: x how full of air a band is (white) or clear (blue), y a thin layer of ash, z fine banding */
  vec3 strata(vec3 p) {
    float s = dot(p, vec3(.24, .92, .31)) + (fbm(p * .42) - .5) * 1.7 + (vnoise(p * 2.1) - .5) * .1;
    float broad = vnoise(vec3(s * 2.6, 1.7, 4.2));
    float thin = vnoise(vec3(s * 12., 9.1, 2.2));
    float air = smoothstep(.4, .85, broad * .68 + thin * .42);
    float ash = smoothstep(.83, .9, vnoise(vec3(s * 6.5 + 30., 3.3, 7.7))) * smoothstep(.3, .55, fbm(p * .5 + 20.));
    return vec3(air, ash, thin);
  }

  /* air caught when the snow closed: small bright beads, strung along the white bands */
  float bubbles(vec3 p) {
    vec3 g = p * 26., id = floor(g), f = fract(g) - .5;
    float h = hash13(id);
    float r = .1 + .2 * h, d = length(f - (hash33(id) - .5) * .5);
    return step(.45, h) * (smoothstep(r, r * .4, d) * .5 + smoothstep(r * 1.25, r, d) * smoothstep(r * .55, r, d));
  }

  /* cups the moving air melts into ice, and the crests left between them: x 1 on a crest, y how far from the cup's middle, z which cup */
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
    return vec3(1. - smoothstep(0., .3, d2 - d1), d1, hid);
  }

  /* the surface's own relief turned into a shading normal */
  vec3 bump(vec3 n, float h) {
    vec3 dpx = acrossP, dpy = downP;
    vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
    float det = dot(dpx, r1);
    return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
  }

  /* how deep the skin is melted in at a place: a cup is deepest in its middle, and the whole of it rolls a little. x the depth, y 1 on a crest */
  vec2 cups() {
    vec3 big = scallops(vUv2 + vec2(0., 3.), .85);
    return vec2(big.y * big.y * .3 + vnoise(vec3(vUv2 * 3.3, 1.)) * .035, big.x);
  }

  /* n0 is the wall itself, n the wall with its cups (bump of cups().x), crest is cups().y */
  vec3 ice(vec3 p, vec3 n0, vec3 n, vec3 v, float crest) {
    float thin = crest * crest;
    // What lies inside is seen a little way under the skin, so it slides as you walk
    vec3 pv = p - v * .14;
    vec3 st = strata(pv);
    float depth = fbm(pv * 1.3 + 2.);
    vec3 body = mix(vec3(.002, .02, .085), vec3(.01, .13, .4), smoothstep(.15, .85, depth * .75 + st.z * .3));
    body = mix(body, vec3(.06, .27, .52), st.x * .55);
    body += vec3(.4, .7, 1.) * bubbles(pv) * (.006 + .1 * st.x);
    body = mix(body, vec3(.004, .005, .007), st.y * .85);
    // Light comes through it: the moon through the thin places of the roof, the night at the mouth
    float sky = pow(clamp(.5 - n0.y * .5, 0., 1.), 1.4);
    float moonlit = smoothstep(.4, .85, fbm(vec3(vUv2.x * .33, vUv2.y * .3, .7)));
    float mouth = smoothstep(${(MOUTH + 4.5).toFixed(2)}, ${(MOUTH + 0.3).toFixed(2)}, p.x);
    float through = .5 + 1.1 * moonlit * (.3 + .7 * sky) + .4 * mouth;
    // Thin crests let more through than the thick middle of a cup
    vec3 c = body * through * (1.15 + .9 * thin) + vec3(.03, .2, .36) * thin * .1 * through;
    float cs = caustic(vUv2 * .5, uTime * .3) + .5 * caustic(vUv2 * .83 + 3., uTime * .22 + 2.);
    c += vec3(.1, .45, .9) * cs * (.03 + .08 * sky);
    // Lamp and crystals light it from inside the hall: softly, for it takes light in rather than throwing it back
    vec3 fromCrystals = crystalLight(p, n), fromLamp = lampLight(p, n);
    c += fromCrystals * (body * 2.2 + vec3(.02, .05, .08)) + fromLamp * (body * 1.2 + vec3(.03, .035, .04));
    // Rime where the cold air comes in, and on whatever faces up
    float rime = smoothstep(.6, .85, fbm(p * 2.3 + 4.) * .62 + mouth * mouth * .36 + max(n0.y, 0.) * .5);
    vec3 cold = vec3(.5, .64, .8) * ((fromCrystals + fromLamp) * 1.2 + outside(p, n0) * 1.6 + vec3(.03, .05, .08)) * (.8 + .4 * vnoise(p * 60.));
    c = mix(c, cold, rime * .7);
    // Wet: it shines, and sharper at a glance
    float fr = pow(1. - max(dot(n, v), 0.), 4.);
    c += gloss(p, n, v, 90.) * (.35 + .65 * fr) * (1. - rime) + vec3(.06, .2, .4) * fr * .3 * through;
    return c;
  }
`

/** What shines in wet ice and wet stone: the lamp, each crystal, and the night sky at the mouth. Needs CAVE_LIGHT and uAuroraTint before it. */
export const GLOSS = /* glsl */ `
  vec3 gloss(vec3 p, vec3 n, vec3 v, float tight) {
    vec3 r = reflect(-v, n);
    vec3 ld = uLamp - p; float ll = length(ld);
    vec3 c = vec3(1., .55, .25) * pow(max(dot(r, ld / ll), 0.), tight) * 1.8 * lampFlicker() / (1. + ll * ll * .1);
    float b = blaze();
    for (int i = 0; i < 7; i++) {
      vec3 d = uCry[i].xyz - p; float dl = length(d);
      c += uCol[i] * (.1 + flare(i) * 2.5 + b * 1.2) * pow(max(dot(r, d / dl), 0.), tight * .25) / (1. + dl * dl * .1);
    }
    return c + (vec3(.03, .05, .09) + uAuroraTint * .16) * smoothstep(.6, 1., -r.x);
  }
`
