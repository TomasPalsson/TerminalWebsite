/**
 * GLSL for the arena's ground and sky. None of these use scene fog: the stands, towers and sky are meant to be seen
 * from far beyond the fog's reach. Neon dusk palette: cyan, magenta, orange, violet, yellow (values > 1 bloom).
 */

export const GREEN = 'vec3(0.3, 1.2, 0.5)'

export const HASH = /* glsl */ `
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`

// pow() of a negative base is undefined in GLSL (NaN on some GPUs), so squares are spelled out
export const PAL = /* glsl */ `
float sq(float x) { return x * x; }
vec3 pal(float k) {
  float i = floor(fract(k) * 5.0);
  if (i < 0.5) return vec3(0.1, 0.95, 1.2);
  if (i < 1.5) return vec3(1.3, 0.12, 0.75);
  if (i < 2.5) return vec3(1.3, 0.55, 0.08);
  if (i < 3.5) return vec3(0.6, 0.3, 1.3);
  return vec3(1.1, 1.0, 0.2);
}
const vec3 HORIZON = vec3(0.62, 0.17, 0.2);
`

export const floorVertex = /* glsl */ `
varying vec2 vP;
varying float vH;
varying vec3 vN;
void main() {
  vP = position.xz;
  vH = position.y;
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const floorFragment = /* glsl */ `
uniform float uTime;
uniform float uRadius;
varying vec2 vP;
varying float vH;
varying vec3 vN;
${HASH}
${PAL}
// Anti-aliased lines every 'size' metres, 'w' pixels wide, gone when too small to resolve
float grid(vec2 p, float size, float w) {
  vec2 q = p / size;
  vec2 d = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  return (1.0 - clamp(min(d.x, d.y) / w, 0.0, 1.0)) * (1.0 - smoothstep(0.15, 0.5, fwidth(q.x)));
}
float line(float x, float w) { return 1.0 - smoothstep(0.0, w, abs(x)); }

// Hills read from the slope's light, glowing contour lines every half metre, warm peaks and cool dips
float relief() {
  vec3 n = normalize(vN);
  return 0.35 + 0.8 * max(dot(n, normalize(vec3(0.5, 0.8, 0.3))), 0.0) + 0.5 * (1.0 - n.y) * 4.0;
}
float contours() {
  float q = vH / 0.5;
  float d = abs(fract(q) - 0.5) / max(fwidth(q), 0.0001);
  return (1.0 - clamp(d / 1.1, 0.0, 1.0)) * smoothstep(0.1, 0.35, abs(vH));
}
vec3 heightTint() {
  return vec3(1.3, 0.35, 0.8) * smoothstep(0.6, 3.0, vH) * 0.1 + vec3(0.1, 0.8, 1.2) * smoothstep(0.3, 1.2, -vH) * 0.1;
}

// The play disc: coloured zones, rune centre, pulsing rings and circuit traces running out from the middle
vec3 arenaFloor(float r, float ang) {
  vec3 zone = mix(vec3(0.1, 0.95, 1.2), vec3(1.3, 0.12, 0.75), smoothstep(10.0, 15.0, r));
  zone = mix(zone, vec3(0.6, 0.3, 1.3), smoothstep(24.0, 29.0, r));
  zone = mix(zone, vec3(1.3, 0.55, 0.08), smoothstep(35.0, 40.0, r));
  float gridLines = grid(vP, 1.0, 1.0) * 0.1 + grid(vP, 8.0, 1.6) * 0.5;
  vec2 cell = floor(vP / 8.0);
  float lit = step(0.6, h21(cell));
  float pool = lit * smoothstep(0.55, 0.0, length(fract(vP / 8.0) - 0.5)) * (0.6 + 0.4 * sin(uTime * 0.9 + h21(cell + 3.0) * 20.0));
  float rings = 0.0;
  for (int i = 0; i < 4; i++) {
    float rr = 12.0 + float(i) * 11.0;
    rings += line(r - rr, 0.28) * (0.6 + 0.4 * sin(uTime * 1.6 + float(i) * 1.7));
  }
  rings += line(r - uRadius + 0.6, 0.5) * 1.3;
  float wave = fract(r / 16.0 - uTime * 0.12);
  float sweep = smoothstep(0.0, 0.01, wave) * (1.0 - smoothstep(0.01, 0.05, wave)) * smoothstep(2.0, 8.0, r);
  // circuit traces: 24 spokes, a third of them dead, bright pulses racing outwards
  float spokeAt = ang * 24.0 / 6.2831853;
  float id = floor(spokeAt + 0.5);
  float off = abs(fract(spokeAt + 0.5) - 0.5) * r * 6.2831853 / 24.0;
  float alive = step(0.35, h21(vec2(id, 5.0)));
  float run = fract(r * 0.05 - uTime * (0.25 + 0.2 * h21(vec2(id, 9.0))) + h21(vec2(id, 2.0)));
  float trace = alive * line(off, 0.09) * smoothstep(5.0, 9.0, r) * (0.25 + 1.4 * run * run * run);
  // centre rune: rings and a turning star
  float rune = line(r - 2.0, 0.12) + line(r - 4.5, 0.1) * 0.7;
  float star = line(abs(fract((ang + uTime * 0.25) * 3.0 / 3.14159265 + 0.5) - 0.5) * r * 1.2, 0.12) * (1.0 - smoothstep(3.5, 4.5, r));
  vec3 col = vec3(0.012, 0.006, 0.04) + zone * 0.055 * (1.0 - r / uRadius * 0.5);
  col += zone * (gridLines * 0.55 + rings * 0.8 + sweep * 0.35 + trace * 0.9 + (rune + star) * 1.1);
  col += pal(h21(cell + 7.0)) * pool * 0.18;
  return col * relief() + zone * contours() * 0.7 + heightTint();
}

// Beyond the stands: dark glassy ground with a faint magenta grid that melts into the horizon
vec3 outerGround(float r) {
  vec3 col = vec3(0.02, 0.008, 0.05) + vec3(1.2, 0.2, 0.7) * grid(vP, 10.0, 1.2) * 0.22 * (1.0 - smoothstep(60.0, 150.0, r));
  return mix(col, HORIZON * 0.6, smoothstep(50.0, 225.0, r));
}

void main() {
  float r = length(vP);
  float ang = atan(vP.y, vP.x);
  float inside = 1.0 - smoothstep(uRadius - 0.2, uRadius + 0.2, r);
  gl_FragColor = vec4(mix(outerGround(r), arenaFloor(min(r, uRadius), ang), inside), 1.0);
}
`

export const wallVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Falling strokes in 240 columns, ten arc-segments of colour all the way round
export const wallFragment = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
${HASH}
${PAL}
void main() {
  float cx = vUv.x * 240.0;
  float col = floor(cx);
  float fx = fract(cx);
  float spd = 0.8 + h21(vec2(col, 1.0)) * 2.2;
  float t = vUv.y * 12.0 + uTime * spd + h21(vec2(col, 7.0)) * 40.0;
  float cell = floor(t);
  float f = fract(t);
  float on = step(0.35, h21(vec2(col, cell)));
  float box = step(0.2, fx) * step(fx, 0.8) * step(0.12, f) * step(f, 0.82);
  float stroke = step(0.4, h21(vec2(col * 3.1 + floor(fx * 3.0), cell * 1.7 + floor(f * 4.0))));
  float tf = fract(t * 0.06);
  float trail = tf * tf * tf;
  float a = box * on * stroke * (0.25 + 0.9 * trail) * (1.0 - vUv.y * 0.55);
  a += exp(-vUv.y * 38.0) * 1.2 + 0.03;
  gl_FragColor = vec4(pal(floor(vUv.x * 10.0) * 0.2 + 0.05), a);
}
`

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

// Dusk gradient, a striped sun resting on the stands straight ahead (-z), a ring round it, aurora and stars
export const skyFragment = /* glsl */ `
uniform float uTime;
varying vec3 vDir;
${HASH}
${PAL}
vec3 sun(vec3 d) {
  vec3 sd = normalize(vec3(0.0, 0.5, -1.0));
  float dist = length(d - sd);
  float y = (d.y - sd.y) / 0.19;
  float disc = 1.0 - smoothstep(0.18, 0.19, dist);
  float k = clamp(0.2 - y, 0.0, 1.0);
  disc *= step(k * 0.6, fract(y * 7.0));
  vec3 body = mix(vec3(1.5, 0.15, 0.7), vec3(1.6, 1.15, 0.2), clamp(y * 0.5 + 0.5, 0.0, 1.0));
  vec3 halo = vec3(1.0, 0.3, 0.45) * exp(-dist * 5.0) * 0.7 + vec3(0.1, 0.9, 1.2) * exp(-sq((dist - 0.33) * 45.0)) * 0.8;
  return body * disc + halo;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float hh = max(h, 0.0);
  vec3 top = vec3(0.02, 0.012, 0.14);
  vec3 mid = vec3(0.5, 0.05, 0.45);
  vec3 col = mix(vec3(1.3, 0.42, 0.12), mid, smoothstep(0.0, 0.2, hh));
  col = mix(col, top, smoothstep(0.14, 0.75, hh));
  col = mix(HORIZON * 0.6, col, smoothstep(-0.02, 0.05, h));
  float az = atan(d.z, d.x);
  float band = exp(-sq((h - 0.42 - 0.07 * sin(az * 4.0 + uTime * 0.3)) * 8.0)) * (0.55 + 0.45 * sin(az * 7.0 - uTime * 0.2));
  col += mix(vec3(0.1, 1.1, 0.7), vec3(1.0, 0.2, 0.9), 0.5 + 0.5 * sin(az * 2.0 + uTime * 0.1)) * band * 0.42 * smoothstep(0.2, 0.4, h);
  vec2 sp = vec2(az * 42.0, h * 70.0);
  vec2 sc = floor(sp);
  float star = step(0.975, h21(sc)) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * (0.6 + 0.4 * sin(uTime * 2.0 + h21(sc + 1.0) * 30.0));
  col += vec3(1.0, 0.9, 1.0) * star * smoothstep(0.2, 0.5, h) * 1.3;
  gl_FragColor = vec4(col + sun(d), 1.0);
}
`

// Binary motes: each point draws a 0 or a 1 in its own square, in every neon colour
export const moteVertex = /* glsl */ `
uniform float uTime;
attribute float aSeed;
varying float vSeed;
varying float vFade;
void main() {
  vSeed = aSeed;
  vec3 p = position;
  p.y = mod(p.y + uTime * (0.6 + aSeed * 1.2), 22.0);
  vFade = smoothstep(0.0, 3.0, p.y) * (1.0 - smoothstep(16.0, 22.0, p.y));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(48.0 * (0.6 + aSeed) / -mv.z, 2.0, 22.0);
  gl_Position = projectionMatrix * mv;
}
`

export const moteFragment = /* glsl */ `
varying float vSeed;
varying float vFade;
${PAL}
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float one = step(0.5, fract(vSeed * 7.0));
  float bar = step(abs(p.x), 0.07) * step(abs(p.y), 0.4);
  float zero = step(0.26, length(p * vec2(1.4, 1.0))) * step(length(p * vec2(1.4, 1.0)), 0.4);
  float a = mix(zero, bar, one) * vFade;
  if (a < 0.01) discard;
  gl_FragColor = vec4(pal(vSeed * 13.0), a * 0.85);
}
`

// Jump pad: a glowing ring on the floor and a column of rising chevrons
export const padVertex = /* glsl */ `
varying vec3 vLocal;
void main() {
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

export const padFragment = /* glsl */ `
uniform float uTime;
varying vec3 vLocal;
void main() {
  float a;
  if (vLocal.y < 0.2) {
    float r = length(vLocal.xz);
    a = smoothstep(0.12, 0.0, abs(r - 1.5)) * 1.2 + smoothstep(1.5, 0.0, r) * (0.25 + 0.15 * sin(uTime * 4.0));
  } else {
    float ang = atan(vLocal.z, vLocal.x);
    float zig = abs(fract(ang / 6.2831853 * 4.0) - 0.5);
    float f = fract(vLocal.y * 0.55 - uTime * 1.4 - zig * 0.5);
    a = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.12, 0.3, f)) * (1.0 - vLocal.y / 5.0) * 0.8;
  }
  gl_FragColor = vec4(${GREEN}, a);
}
`
