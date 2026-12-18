import * as THREE from 'three'
import { WIND } from '../heath'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'
import { G, JET, TALLEST, type Burst } from './geyserCycle'
import { POOL, WATER } from './geyserLayout'
import { fogUniforms } from './springWater'

/**
 * The water of an eruption while it is still going up: a solid jet out of the pipe, not a cloud. It is a tube whose
 * every ring is one parcel of water: the lowest left the pipe this moment, the highest when the burst began, and
 * the shader puts each where a thing thrown that fast would be by now. So it shoots up, slows, and stands for a
 * breath; its streaks travel with the water; and towards the top, where the water has spent its speed, it tears
 * open and the cloud's spray and sheets (geyserJet.ts) take over. Two skins: the core, and a looser one round it.
 */

const [RINGS, SIDES, SKINS] = [22, 14, 2]
/** Seconds after a burst for which there is anything of it to draw */
export const STANDS = JET + 2.2
/** How hard the wind leans it, metres a second: the same as the cloud's water */
const BLOW = 1.5

export function columnGeometry(): THREE.BufferGeometry {
  const [at, index]: number[][] = [[], []]
  for (let skin = 0; skin < SKINS; skin++) {
    const base = at.length / 3
    for (let ring = 0; ring <= RINGS; ring++) {
      for (let side = 0; side <= SIDES; side++) at.push(ring / RINGS, (side / SIDES) * Math.PI * 2, skin)
    }
    for (let ring = 0; ring < RINGS; ring++) {
      for (let side = 0; side < SIDES; side++) {
        const a = base + ring * (SIDES + 1) + side
        index.push(a, a + 1, a + SIDES + 1, a + 1, a + SIDES + 2, a + SIDES + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  // Not places: how far up the jet (0 the pipe, 1 its top), the angle round it, and which skin
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setIndex(index)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(WIND[0] * 1.5, TALLEST / 2, WIND[1] * 1.5), TALLEST / 2 + 3)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime;
  uniform vec2 uBurst, uWind;
  varying vec3 vJet;
  varying float vAge, vLit;
  const float G = ${G.toFixed(2)}, JET = ${JET.toFixed(2)};

  void main() {
    float since = uTime - uBurst.x;
    float v0 = sqrt(2.0 * G * ${TALLEST.toFixed(1)} * max(uBurst.y, 0.01));
    // This ring's parcel: when it left the pipe, how fast, and how long ago
    float sent = mix(clamp(since, 0.0, JET), 0.0, position.x);
    float t = max(since - sent, 0.0);
    float v = v0 * (1.0 - 0.45 * sent * sent / (JET * JET));
    float up = v * t - 0.5 * G * t * t;
    float age = t * G / v;
    float skin = position.z;
    // Thin and hard at the pipe, opening as it slows; it comes in surges, each a bulge that rides up with its water
    float wide = (${(POOL.throat * 0.75).toFixed(3)} + 0.16 * skin) * (1.0 + 2.1 * age * age + 0.7 * skin * age);
    wide *= 1.0 + 0.22 * sin(sent * 23.0 + position.y * 2.0 + skin * 1.7) + 0.12 * sin(sent * 51.0 - position.y * 3.0);
    vec2 gust = uWind * (0.8 + 0.4 * sin(uTime * 0.13));
    vec3 at = vec3(cos(position.y) * wide, ${WATER.toFixed(2)} + max(up, -0.2), sin(position.y) * wide);
    at.xz += gust * t * t * 0.2;
    vJet = vec3(position.y, sent, skin);
    vAge = since < 0.0 ? 9.0 : age;
    // The moon lights one side of it
    vLit = 0.78 + 0.3 * dot(vec2(cos(position.y), sin(position.y)), normalize(vec2(${MOON.x.toFixed(3)}, ${MOON.z.toFixed(3)})));
    vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform vec3 uTint;
  varying vec3 vJet;
  varying float vAge, vLit;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    float skin = vJet.z;
    // Ropes of water that keep to the parcel they left the pipe with; round the jet they meet themselves again
    float round = abs(fract(vJet.x / 6.2832 + 0.5) - 0.5) * 2.0;
    float rope = noise(vec2(round * 5.0 + skin * 7.0, vJet.y * 13.0));
    float fine = noise(vec2(round * 15.0 + skin * 3.0, vJet.y * 41.0));
    float dense = rope * 0.6 + fine * 0.4;
    // Whole at the pipe; open and stringy where the water has spent itself; nothing left of it past the top
    float gap = mix(-0.3, 0.72, smoothstep(0.1, 1.0, vAge)) + 0.14 * skin;
    float alpha = smoothstep(gap, gap + 0.25, dense) * smoothstep(1.2, 0.85, vAge) * mix(0.96, 0.62, skin);
    if (alpha < 0.01) discard;
    // Turquoise as it leaves the pool, white as soon as air is in it
    vec3 col = mix(vec3(0.3, 0.78, 0.82), vec3(0.8, 0.9, 1.0), smoothstep(0.02, 0.45, vAge + 0.25 * dense));
    col = (col + uTint * 0.2) * (0.62 + 0.5 * dense) * vLit;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export type Column = { material: THREE.ShaderMaterial; burst: THREE.Vector2 }

/** The jet's material, and the burst it draws */
export function columnMaterial(): Column {
  const burst = new THREE.Vector2(-1e4, 0)
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, uBurst: { value: burst }, uWind: { value: new THREE.Vector2(WIND[0] * BLOW, WIND[1] * BLOW) }, ...fogUniforms() }
  return { material: new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }), burst }
}

/** Gives the jet a burst to draw */
export function shoot(column: Column, burst: Burst): void {
  column.burst.set(burst.at, burst.power)
}
