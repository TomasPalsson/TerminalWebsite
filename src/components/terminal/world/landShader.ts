import { WIDE_NOISE } from '../skyShaders'
import { SCAN_PARS } from './scans'

/**
 * What the land is made of, pixel by pixel. Level ground is wind-packed snow from one repeating picture (snowTile.ts)
 * laid twice, at two sizes; whatever is too steep to hold snow is basalt in lava flows, one above the other, each a dark
 * cliff with a white ledge on top and snow in its gullies; where the wind has scoured a slope bare the frozen grass
 * shows; and at the water the snow ends on wet black sand and shingle.
 *
 * Counted per pixel of level snow: 3 noise and 2 picture lookups, 3 more lookups within 30 m of the walker, and 7 noise
 * on a slope (before the tile: 23 noise and 6 lookups everywhere). Rock (6 lookups, as before), grass and beach (3
 * each) pay for themselves only where they are. On low quality the lookups near the walker and the grass are left out.
 */
export const LAND_PARS = /* glsl */ `
  varying vec3 vPlace;
  uniform float uTime, uThrift;
  uniform vec3 uAuroraTint;
  uniform sampler2D uScanSnow, uScanRock, uScanTurf, uScanShore, uSnowTile;
  ${WIDE_NOISE}
  ${SCAN_PARS}
  /** The wind comes down the fjord from the north-west: metres along it and across it */
  vec2 downwind(vec2 p) { return vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34); }
  /** A lean the tile gives along and across the wind, turned back to east and south */
  vec2 upwind(vec2 lean) { return vec2(lean.x * 0.94 - lean.y * 0.34, lean.y * 0.94 + lean.x * 0.34); }
  /** Something that runs down a slope whichever way the slope faces: gullies, the joints of columns */
  float downhill(vec3 p, vec3 n, float across, float up) {
    vec2 w = abs(n.xz) / (abs(n.x) + abs(n.z) + 0.001);
    return w.x * noise(vec2(p.z * across, p.y * up)) + w.y * noise(vec2(p.x * across + 31.0, p.y * up));
  }
`

/** Before the lights: which way the surface faces and what colour it is */
export const LAND_SURFACE = /* glsl */ `
  float away = length(vViewPosition);
  float near = 1.0 / (1.0 + away * 0.06);
  vec3 worldN = inverseTransformDirection(normal, viewMatrix);
  vec3 pdx = dFdx(vPlace), pdy = dFdy(vPlace);
  float steep = 1.0 - worldN.y;
  float patchy = noise(vPlace.xz * 0.9);
  float scour = noise(vPlace.xz * 0.045 + 4.0);
  float swell = noise(vPlace.xz * 0.5 + 9.0);

  // Packed snow, the same picture small and large: the large one is what is seen from a hill
  vec2 wind = downwind(vPlace.xz);
  vec4 small = texture2D(uSnowTile, wind / vec2(3.1, 2.7));
  vec4 large = texture2D(uSnowTile, wind / vec2(14.0, 9.0) + 0.37);
  float cut = mix(0.35, 1.0, smoothstep(0.3, 0.7, scour));
  vec2 lean = upwind((small.xy - 0.5) * 1.5 * near + (large.xy - 0.5) * 1.1) * cut;
  float packed = small.z * 0.45 + large.z * 0.55;

  float rock = 0.0, cliff = 0.0, tone = 0.5, grass = 0.0;
  vec4 crag = vec4(0.0);
  vec3 side = scanSides(worldN);
  if (steep > 0.06) {
    // Lava flows lie one on another, a few metres each: the foot of each is a wall, its top a shelf that holds snow
    // No two are as thick, none lies level, and some have lost their shelf to the one above
    float lift = vPlace.y * 0.36 + noise(vPlace.xz * 0.05) * 2.6 + noise(vPlace.xz * 0.37 + 2.0) * 0.4;
    lift += 0.3 * sin(lift * 2.1);
    float flow = floor(lift);
    tone = hash21(vec2(flow, 7.0));
    cliff = tone < 0.3 ? 1.0 : 1.0 - smoothstep(0.5 + tone * 0.25, 0.64 + tone * 0.25, fract(lift));
    float gully = downhill(vPlace, worldN, 0.33, 0.045);
    rock = smoothstep(0.2, 0.33, steep + (cliff - 0.55) * 0.2 - (gully - 0.45) * 0.42 + (patchy - 0.5) * 0.1);
    // Slopes the wind keeps bare, where last summer's grass stands frozen
    grass = smoothstep(0.46, 0.6, scour + (patchy - 0.5) * 0.25 - packed * 0.2) * smoothstep(0.06, 0.12, steep) * (1.0 - rock) * (1.0 - uThrift);
  }
  float beach = smoothstep(-4.6, -5.15, vPlace.y + (patchy - 0.5) * 0.7 + (swell - 0.5) * 0.6);
  if (rock > 0.02) {
    vec3 turned = vec3(vPlace.x * 0.80 - vPlace.z * 0.60, vPlace.y, vPlace.x * 0.60 + vPlace.z * 0.80);
    vec3 tdx = dFdx(turned), tdy = dFdy(turned);
    crag = scanFrom(uScanRock, vPlace / 2.6, side, pdx / 2.6, pdy / 2.6) * 0.8 + scanFrom(uScanRock, turned / 11.0, side, tdx / 11.0, tdy / 11.0) * 1.2;
  } else if (beach > 0.02) {
    crag = scanFrom(uScanShore, vPlace / 2.4, side, pdx / 2.4, pdy / 2.4);
  }
  // The edge of the snow follows the rock's own shapes
  rock = smoothstep(0.22, 0.6, rock + (crag.w * 0.3 + crag.y * 0.2) * step(0.02, rock));
  // Snow stays in every crack and on every knob of the rock that faces up
  float dusted = smoothstep(0.1, 0.5, crag.y * 0.5 + crag.w * 0.35 + worldN.y - 0.62 - cliff * 0.12) * (1.0 - beach);
  rock *= 1.0 - 0.75 * dusted;
  float bare = max(rock, beach * 0.94);

  vec4 crust = vec4(0.0), tuft = vec4(0.0);
  if (away < 30.0 && uThrift < 0.5) crust = scanFrom(uScanSnow, vPlace / 1.3, side, pdx / 1.3, pdy / 1.3) * smoothstep(30.0, 12.0, away);
  if (grass > 0.02) tuft = scanFrom(uScanTurf, vPlace / 1.6, side, pdx / 1.6, pdy / 1.6);
  // The grass stands in tufts with snow between them
  if (grass > 0.02) grass *= smoothstep(0.36, 0.74, noise(vPlace.xz * 1.9) * 0.7 + noise(vPlace.xz * 6.3) * 0.3 + tuft.w * 0.35) * (1.0 - beach);

  worldN = normalize(worldN + vec3(-lean.x, 0.0, -lean.y) * (1.0 - bare) + crust.xyz * (1.0 - bare) * 0.3 * near + tuft.xyz * grass * 0.6 + crag.xyz * bare * mix(0.6, 1.2, near));
  normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);

  // Basalt: each flow its own grey, standing in columns, rust where water runs
  float column = rock > 0.02 ? downhill(vPlace, worldN, 2.3, 0.22) : 0.5;
  vec3 stone = mix(vec3(0.05, 0.052, 0.06), vec3(0.15, 0.138, 0.128), tone * 0.6 + column * 0.4) * max(0.3, 1.0 + crag.w * 0.9) * (0.75 + 0.5 * cliff);
  // Black sand and shingle, darker and glassy where the sea has just been
  float wet = smoothstep(-5.02, -5.34, vPlace.y);
  vec3 sand = mix(vec3(0.05, 0.048, 0.05), vec3(0.2, 0.19, 0.18), smoothstep(-0.1, 0.6, crag.w)) * mix(1.0, 0.5, wet);
  // The spray freezes to a white rim just above the water
  float rim = smoothstep(0.16, 0.0, abs(vPlace.y + 5.2 + (swell - 0.5) * 0.12)) * smoothstep(0.35, 0.6, patchy + crag.w * 0.3);
  sand = mix(sand, vec3(0.42, 0.50, 0.56), rim * 0.8);
  vec3 straw = mix(vec3(0.16, 0.115, 0.05), vec3(0.36, 0.27, 0.12), clamp(0.5 + tuft.w, 0.0, 1.0));
  // Hollows between the drifts lie in their own shade, and old hard snow is greyer than what fell today
  diffuseColor.rgb *= (0.86 + 0.14 * smoothstep(0.1, 0.75, packed)) * (0.94 + 0.06 * swell) * (1.0 + crust.w * 0.04);
  diffuseColor.rgb = mix(diffuseColor.rgb, straw, grass * 0.85);
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, stone, rock), sand, beach * 0.94);
  roughnessFactor = mix(mix(roughnessFactor, 0.55, rock), mix(0.7, 0.3, wet * (1.0 - rim)), beach * 0.94);
`

/** After the lights: the aurora on the snow, and the crystals that happen to face you */
export const LAND_LIGHT = /* glsl */ `
  // Light from the curtains overhead, and a little of it gone blue inside the snow
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uAuroraTint * (0.35 + 0.65 * worldN.y) * 0.085;
  vec3 eye = normalize(cameraPosition - vPlace);
  vec3 glitter = vec3(0.0);
  // Two sizes of crystal: one to see at your feet, one that carries on across the yard. Each goes out before it
  // would be smaller than a pixel, which is what makes glitter crawl.
  for (float size = 0.0; size < 2.0; size += 1.0) {
    vec2 grid = vPlace.xz * mix(88.0, 23.0, size);
    float fine = max(length(dFdx(grid)), length(dFdy(grid)));
    if (fine > 0.7) continue;
    vec2 cell = floor(grid);
    float chance = hash21(cell + size * 51.0);
    if (chance < 0.93) continue;
    float facing = fract(chance * 57.0 + dot(eye.xz, vec2(hash21(cell + 3.0), hash21(cell + 8.0))) * 9.0 + eye.y * 5.0);
    float spot = smoothstep(0.34, 0.08, length(fract(grid) - 0.5));
    glitter += vec3(0.75, 0.95, 1.0) * smoothstep(0.86, 1.0, facing) * spot * (chance - 0.93) * 14.0 * smoothstep(0.7, 0.3, fine) * mix(1.6, 1.0, size);
  }
  reflectedLight.directSpecular += glitter * (1.0 - bare) * (1.0 - grass) * (0.55 + 0.45 * packed);
`
