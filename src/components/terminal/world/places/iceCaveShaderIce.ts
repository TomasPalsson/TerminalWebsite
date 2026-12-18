import { MOUTH } from './iceCaveLayout'

/**
 * Glacier ice, as the hall's walls and roof are made of it: old snow pressed clear and blue, laid down in layers that
 * still run nearly level along the wall, melted into smooth cups by the air that moves through the cave, wet, and
 * frosted where the cold gets in. Needs NOISE, CAVE_LIGHT and GLOSS before it, and the hall's own varyings (vUv2 runs
 * along the hall and round its arch, in metres). `w` is one slow noise the hall asks for once and hands round.
 * With CAVE_LOW defined (a weak device) the bubble trails, the frost's own grain and the crystals' glints are left out.
 */
export const GLACIER = /* glsl */ `
  /* what one layer of the glacier is like, by its height: a number that changes smoothly from layer to layer */
  float layer(float s) {
    float i = floor(s), f = fract(s); f = f * f * (3. - 2. * f);
    return mix(hash13(vec3(i, 3.1, 7.7)), hash13(vec3(i + 1., 3.1, 7.7)), f);
  }

  /* how high in the glacier's layers a place lies: they follow height, tilted a little, and are folded here and there */
  float bed(vec3 p, float w) {
    return p.y + p.x * .15 - p.z * .06 + (w - .5) * .55 + .09 * sin(p.x * 1.7 + p.z * 1.3 + w * 5.) * smoothstep(.45, .8, w);
  }

  /* the layers: x how full of air one is (pale) or clear (blue), y a thin layer of ash and grit, z fine banding */
  vec3 strata(float s, float w) {
    float broad = layer(s * 1.7), thin = layer(s * 10. + 5.);
    float air = smoothstep(.35, .9, broad * .85 + thin * .2);
    float ash = smoothstep(.74, .9, layer(s * 3.3 + 30.)) * (.45 + .55 * smoothstep(.25, .6, w)) * (.7 + .3 * thin);
    return vec3(air, ash, thin);
  }

  /* air caught when the snow closed, drawn out into faint trails along the layers */
  float trails(vec3 p, float s) {
    vec3 g = vec3(p.x * 7., s * 44., p.z * 7.), id = floor(g), f = fract(g) - .5;
    float h = hash13(id);
    return step(.72, h) * smoothstep(.45, .1, abs(f.y)) * smoothstep(.5, .15, length(f.xz + (h - .86) * 1.4));
  }

  /* the cups moving air melts into ice, a hand to a shoulder wide: xy which way a cup's side leans (along the hall, round the arch), z 0 in its middle to 1 at its rim */
  vec3 cups(vec2 uv) {
    const vec2 size = vec2(.5, .38);
    // No cup is quite round
    uv += .07 * sin(uv.yx * vec2(2.3, 2.9) + vec2(1., 4.));
    vec2 g = uv / size, i = floor(g - .5), f = g - i, lean = vec2(0.);
    float sum = 0.;
    // Each cup's middle stays well inside its own square, so the four squares round a place are all that can be near.
    // The cups are bowls that run into one another, so the crest between two is rounded and nowhere is there an edge.
    for (int a = 0; a <= 1; a++) for (int b = 0; b <= 1; b++) {
      vec2 o = vec2(float(a), float(b)), id = i + o;
      vec2 h = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453);
      vec2 pt = o + .5 + (h - .5) * .6 - f;
      float e = exp(-11. * dot(pt, pt));
      sum += e; lean -= pt * e;
    }
    return vec3(lean / sum * .27 / size, clamp(sqrt(max(-log(sum) / 11., 0.)) * 1.7, 0., 1.));
  }

  /* the wall with its cups: n0 leaned the way the cup's side does */
  vec3 melted(vec3 n0, vec3 cup) {
    vec3 along = normalize(vec3(1., 0., 0.) - n0 * n0.x + vec3(0., 0., 1e-3));
    return normalize(n0 - along * cup.x - cross(n0, along) * cup.y);
  }

  /* n0 is the wall itself, n the wall with its cups */
  vec3 ice(vec3 p, vec3 n0, vec3 n, vec3 v, vec3 cup, float w) {
    float rim = smoothstep(.25, 1., cup.z);
    // What lies inside is seen a little way under the skin, so it slides as you walk
    vec3 pv = p - v * .14;
    float s = bed(pv, w);
    // Under a flat roof a layer shows as a ring or a blot, not a band: there the ice is taken as all of a piece
    vec3 st = strata(s, w) * smoothstep(.8, .25, -n0.y);
    // Deep and clear in the middle of a cup, where the eye goes far in; paler to its rim
    vec3 body = mix(vec3(.002, .02, .095), vec3(.008, .1, .36), clamp(w * .6 + st.z * .1 + rim * .3, 0., 1.));
    body = mix(body, vec3(.1, .32, .56), st.x * (.55 + .15 * rim));
    #ifndef CAVE_LOW
    body += vec3(.5, .75, 1.) * trails(pv, s) * (.006 + .03 * st.x);
    #endif
    body = mix(body, vec3(.006, .008, .011), st.y * .85);
    // Light comes through it: the moon through the thin places of the roof, the night at the mouth
    float sky = pow(clamp(.5 - n0.y * .5, 0., 1.), 1.4);
    float mouth = smoothstep(${(MOUTH + 4.5).toFixed(2)}, ${(MOUTH + 0.3).toFixed(2)}, p.x);
    float through = .5 + 1.1 * smoothstep(.45, .8, w) * (.3 + .7 * sky) + .4 * mouth;
    // It comes from above and from the mouth, so the side of a cup turned that way is the lighter: a soft fall from rim to rim
    float turned = dot(n - n0, vec3(-.35, .93, 0.));
    vec3 c = body * through * max(.25, 1.1 + 3. * turned + .3 * rim);
    // Lamp and crystals light it from inside the hall: softly, for it takes light in rather than throwing it back
    vec3 fromCrystals = crystalLight(p, n), fromLamp = lampLight(p, n);
    c += fromCrystals * (body * 2.2 + vec3(.02, .05, .08)) + fromLamp * (body * 1.4 + vec3(.03, .035, .04));
    // Rime where the cold air comes in, and on whatever faces up: the only white there is
    #ifdef CAVE_LOW
    float frost = w, grain = 1.;
    #else
    float frost = vnoise(p * 2.3 + 4.), grain = .8 + .4 * hash13(floor(p * 70.));
    #endif
    float rime = smoothstep(.58, .85, frost * .62 + mouth * mouth * .36 + max(n0.y, 0.) * .5);
    vec3 cold = vec3(.5, .64, .8) * ((fromCrystals + fromLamp) * 1.2 + outside(p, n0) * 1.6 + vec3(.03, .05, .08)) * grain;
    c = mix(c, cold, rime * .7);
    // Wet: the lamp glints small and sharp where a cup's side turns to it, and the whole of it shines at a glance
    float fr = pow(1. - max(dot(n, v), 0.), 4.);
    c += gloss(p, n, v, 260.) * (.5 + .5 * fr) * (.35 + .65 * rim) * (1. - rime) + vec3(.05, .17, .36) * fr * .25 * through;
    return c;
  }
`

/** What shines in wet ice and wet stone: the lamp, each crystal, and the night sky at the mouth. Needs CAVE_LIGHT and uAuroraTint before it. */
export const GLOSS = /* glsl */ `
  vec3 gloss(vec3 p, vec3 n, vec3 v, float tight) {
    vec3 r = reflect(-v, n);
    vec3 ld = uLamp - p; float ll = length(ld);
    vec3 c = vec3(1., .55, .25) * pow(max(dot(r, ld / ll), 0.), tight) * 1.8 * lampFlicker() / (1. + ll * ll * .1);
    #ifndef CAVE_LOW
    float b = blaze();
    for (int i = 0; i < 7; i++) {
      vec3 d = uCry[i].xyz - p; float dl = length(d);
      c += uCol[i] * (.1 + flare(i) * 2.5 + b * 1.2) * pow(max(dot(r, d / dl), 0.), tight * .25) / (1. + dl * dl * .1);
    }
    #endif
    return c + (vec3(.03, .05, .09) + uAuroraTint * .16) * smoothstep(.6, 1., -r.x);
  }
`
