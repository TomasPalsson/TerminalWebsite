/** GLSL for everything outside the play circle: skyscrapers, coliseum stands, floating holograms, light beams */
import { HASH, PAL } from './stageShaders'

// Skyscrapers: dark glass, a lattice of windows in the building's own colour, neon strips, a lit crown, dusk haze
export const towerVertex = /* glsl */ `
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vSize;
varying vec2 vSeed;
varying vec3 vWorld;
void main() {
  vLocal = position;
  vNormal = normal;
  vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vSeed = instanceMatrix[3].xz;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

export const towerFragment = /* glsl */ `
uniform float uTime;
varying vec3 vLocal;
varying vec3 vNormal;
varying vec3 vSize;
varying vec2 vSeed;
varying vec3 vWorld;
${HASH}
${PAL}
void main() {
  bool side = abs(vNormal.y) < 0.5;
  float k = h21(vSeed);
  vec3 wc = pal(k * 3.7);
  vec3 tint = pal(k * 3.7 + 0.2 + 0.2 * step(0.5, fract(k * 9.0)));
  vec2 face = abs(vNormal.x) > 0.5 ? vec2(vLocal.z * vSize.z, vLocal.y * vSize.y) : vec2(vLocal.x * vSize.x, vLocal.y * vSize.y);
  vec2 cell = floor(face / vec2(1.6, 2.6));
  vec2 inCell = fract(face / vec2(1.6, 2.6));
  vec2 id = cell + vSeed * 0.37 + (abs(vNormal.x) > 0.5 ? 11.0 : 0.0);
  float win = step(0.3, inCell.x) * step(inCell.x, 0.7) * step(0.25, inCell.y) * step(inCell.y, 0.65);
  float lit = step(0.55, h21(id));
  float blink = 0.6 + 0.4 * step(0.5, fract(h21(id + 4.0) * 5.0 + uTime * 0.25 * h21(id + 9.0)));
  float y = vLocal.y * vSize.y;
  float strip = step(0.93, fract(face.x / 6.0)) * step(0.4, fract(k * 5.0));
  float crown = smoothstep(0.975, 1.0, vLocal.y);
  float band = smoothstep(0.9, 1.0, fract(y / 14.0)) * 0.6;
  vec3 body = mix(vec3(0.03, 0.012, 0.09), tint * 0.14, exp(-y * 0.05));
  vec3 col = body + wc * float(side) * win * lit * blink * 1.0 + tint * (float(side) * (strip + band) * 0.8 + crown * 1.6);
  float dist = length(vWorld.xz);
  float haze = smoothstep(70.0, 210.0, dist) * 0.75 * (1.0 - smoothstep(0.0, 120.0, y) * 0.5);
  gl_FragColor = vec4(mix(col, HORIZON * 0.55, haze), 1.0);
}
`

// Stands: concentric tiers seen from inside; every seat is a dot of colour, arches break the ring, rims glow
export const standVertex = /* glsl */ `
attribute float aTier;
varying vec2 vUv;
varying float vTier;
varying float vY;
void main() {
  vUv = uv;
  vTier = aTier;
  vY = position.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const standFragment = /* glsl */ `
uniform float uTime;
uniform float uTop[4];
varying vec2 vUv;
varying float vTier;
varying float vY;
${HASH}
${PAL}
void main() {
  float top = vTier < 0.5 ? uTop[0] : vTier < 1.5 ? uTop[1] : vTier < 2.5 ? uTop[2] : uTop[3];
  float cols = 220.0 + vTier * 24.0;
  vec2 g = vec2(vUv.x * cols, vY / 0.8);
  vec2 c = floor(g);
  float seat = smoothstep(0.38, 0.22, length(fract(g) - 0.5));
  float who = h21(c + vTier * 17.0);
  float on = step(0.3, who) * (0.65 + 0.35 * sin(uTime * (1.5 + who * 3.0) + who * 40.0));
  float cheer = 0.5 + 0.5 * sin(uTime * 2.0 - vUv.x * 62.8318 + vTier);
  vec3 crowd = pal(who * 5.0 + vTier * 0.2) * seat * on * (0.5 + 0.5 * cheer);
  vec3 rim = pal(vTier * 0.2 + 0.05) * smoothstep(top - 0.55, top - 0.05, vY) * 2.2;
  float arch = fract(vUv.x * 12.0);
  float gate = step(0.44, arch) * step(arch, 0.56) * step(vY, 3.2);
  float frame = (step(0.42, arch) * step(arch, 0.58) - step(0.44, arch) * step(arch, 0.56)) * step(vY, 3.6);
  vec3 base = vec3(0.025, 0.01, 0.07) + pal(vTier * 0.2 + 0.4) * 0.03 * smoothstep(0.0, top, vY);
  vec3 col = (base + crowd * 0.9 + rim) * (1.0 - gate) + pal(vTier * 0.2 + 0.25) * frame * 1.6;
  gl_FragColor = vec4(col, 1.0);
}
`

// Holograms: see-through shapes that glow at the silhouette, with scanlines drifting up
export const holoVertex = /* glsl */ `
attribute float aHue;
varying float vHue;
varying vec3 vN;
varying vec3 vV;
varying float vWy;
void main() {
  vHue = aHue;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = mat3(modelViewMatrix * instanceMatrix) * normal;
  vV = -mv.xyz;
  vWy = (modelMatrix * instanceMatrix * vec4(position, 1.0)).y;
  gl_Position = projectionMatrix * mv;
}
`

export const holoFragment = /* glsl */ `
uniform float uTime;
varying float vHue;
varying vec3 vN;
varying vec3 vV;
varying float vWy;
${PAL}
void main() {
  float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float scan = 0.5 + 0.5 * sin(vWy * 0.9 - uTime * 2.0);
  float a = 0.12 + f * f * 1.1 + scan * 0.12;
  gl_FragColor = vec4(pal(vHue) * 1.1, a);
}
`

// Light beams: a tall open cylinder per colour, fading as it climbs
export const beamVertex = /* glsl */ `
attribute float aHue;
varying float vHue;
varying vec2 vUv;
void main() {
  vHue = aHue;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}
`

export const beamFragment = /* glsl */ `
uniform float uTime;
varying float vHue;
varying vec2 vUv;
${PAL}
void main() {
  float a = sq(1.0 - vUv.y) * 0.5 * (0.75 + 0.25 * sin(uTime * 2.0 + vHue * 30.0 + vUv.y * 12.0));
  gl_FragColor = vec4(pal(vHue), a);
}
`
