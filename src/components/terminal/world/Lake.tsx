'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { WORLD_SKY } from './sky'
import { edgeAt } from './ice'
import { ridgeGeometry, ridgeMaterial } from './lakeRidge'
import { PLACES, levelOf } from './terrain'
import { worldUniforms } from './worldUniforms'

/** Height of the ice over the level ground of the lake bed */
export const ICE = 0.03
const { x: LAKE_X, z: LAKE_Z } = PLACES.lake

const SIDES = 128

/** A fan from the middle to the shore; `aOut` runs 0 to 1 along every blade */
function iceGeometry(): THREE.BufferGeometry {
  const position = [0, 0, 0]
  const out = [0]
  const index: number[] = []
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2
    const r = edgeAt(a) + 1.2
    position.push(Math.cos(a) * r, 0, Math.sin(a) * r)
    out.push(1)
    index.push(0, ((i + 1) % SIDES) + 1, i + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1))
  g.setIndex(index)
  return g
}

const VERT = /* glsl */ `
  varying vec3 vWorld;
  attribute float aOut;
  varying vec2 vFlat;
  varying float vOut;
  void main() {
    vOut = aOut;
    vFlat = position.xz;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
/** Ice: the sky in it; where it is clear, cracks and bubbles frozen at different depths under it; snow blown over it */
const FRAG = /* glsl */ `
  varying vec3 vWorld;
  varying vec2 vFlat;
  varying float vOut;
  ${WORLD_SKY}

  /** Distance to the nearest crack: edges between scattered cells */
  float crack(vec2 p) {
    vec2 cell = floor(p);
    float a = 9.0, b = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = cell + vec2(float(i), float(j));
      vec2 o = g + vec2(hash21(g), hash21(g + 17.0));
      float d = length(p - o);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    return b - a;
  }

  /** How near a crack is: 1 on it, 0 a line's width off. The lines wander, so no two stretches break alike. */
  float cracked(vec2 q, vec2 scale, float wide) {
    vec2 w = q + (vec2(noise(q * 2.3), noise(q * 2.3 + 8.0)) - 0.5) * 0.5 + (vec2(noise(q * 11.0), noise(q * 11.0 + 4.0)) - 0.5) * 0.07;
    return smoothstep(wide, wide * 0.25, crack(w * scale));
  }

  /** White plates of gas in one sheet of the ice: grid of them to a metre, each shrunk to a share of its full size */
  float plates(vec2 q, float grid, float shrink) {
    vec2 b = q * grid, cell = floor(b);
    vec2 off = fract(b) - 0.5 - 0.56 * (vec2(hash21(cell + 1.0), hash21(cell + 2.0)) - 0.5);
    float size = hash21(cell + 3.0);
    float radius = (0.04 + 0.17 * size * size) * shrink;
    return step(0.66, hash21(cell)) * smoothstep(radius, radius * 0.7, length(off));
  }

  /** What lies frozen in clear ice, seen through it: slide is how far a thing a metre down seems to shift */
  vec3 frozenIn(vec2 p, vec2 slide) {
    vec3 pale = vec3(0.45, 0.66, 0.74);
    vec3 seen = vec3(0.0);
    // The great cracks go right through: sharp at the top, and met again, wider and fainter, where they reach the dark
    float wide = 0.004 + 0.02 * pow(noise(p * 0.9 + 2.0), 3.0);
    float there = smoothstep(0.2, 0.45, noise(p * 0.21 + 5.0));
    seen += pale * (cracked(p, vec2(0.22, 0.4), wide) * 0.6 + cracked(p + slide * 0.11, vec2(0.22, 0.4), wide * 3.0) * 0.1) * there;
    // Older ones healed over and hairlines where it rang in the cold, each in a sheet of its own further down
    for (int k = 0; k < 3; k++) {
      vec2 q = p + slide * (0.05 + float(k) * 0.14) + float(k) * 3.1;
      float healed = cracked(q + 7.3, vec2(0.3, 0.26), 0.012) * smoothstep(0.35, 0.6, noise(q * 0.21 + float(k) * 5.0)) * 0.22;
      float hair = cracked(q, vec2(1.3 - 0.3 * float(k)), 0.02) * smoothstep(0.42, 0.7, noise(q * 0.5 + float(k))) * 0.1;
      seen += pale * (healed + hair) * (1.0 - 0.25 * float(k));
    }
    // Marsh gas froze in on its way up, plate above plate, the lower ones caught earlier and smaller
    float gassy = smoothstep(0.5, 0.72, noise(p * 0.45 + 3.0));
    float big = smoothstep(0.55, 0.78, noise(p * 0.23 + 11.0));
    for (int k = 0; k < 4; k++) {
      vec2 q = p + slide * (0.03 + float(k) * 0.05);
      float fade = 1.0 - 0.2 * float(k);
      seen += vec3(0.6, 0.76, 0.82) * (plates(q, 17.0, fade) * gassy + plates(q + 7.0, 6.0, fade) * big * 0.7) * 0.3 * fade;
    }
    return seen;
  }

  /** How much snow the wind has left: long tails combed downwind, thick in their middles, a veil at their edges */
  float windblown(vec2 p) {
    float drift = fbm(vec2(p.x * 0.16 + p.y * 0.04, p.y * 0.5 - p.x * 0.02) + 2.0) + (noise(p * vec2(0.9, 4.0)) - 0.5) * 0.1 + (noise(p * vec2(3.0, 15.0)) - 0.5) * 0.045;
    float veil = smoothstep(0.44, 0.58, drift) * 0.3 * (0.4 + 0.6 * noise(p * vec2(5.0, 34.0)));
    return max(smoothstep(0.55, 0.63, drift) * 0.9, veil);
  }

  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    vec2 p = vFlat;
    // Two kinds of ice: black and clear where it froze on a still night, grey and blind where snow fell into the water
    float milky = smoothstep(0.55, 0.75, fbm(p * 0.13 + 4.0));
    vec2 bend = vec2(noise(p * 0.7) - 0.5, noise(p * 0.7 + 9.0) - 0.5) * 0.035 + vec2(noise(p * 9.0) - 0.5, noise(p * 9.0 + 5.0) - 0.5) * mix(0.008, 0.03, milky);
    vec3 n = normalize(vec3(bend.x, 1.0, bend.y));
    vec3 r = reflect(ray, n);
    r.y = abs(r.y) + 0.003;
    float fresnel = 0.09 + 0.91 * pow(1.0 - max(dot(-ray, n), 0.0), 3.5);
    vec3 col = heavens(normalize(r)) * fresnel * mix(1.0, 0.6, milky);
    vec3 deep = vec3(0.004, 0.020, 0.030) + uAuroraTintIce * 0.02;
    vec3 under = deep + frozenIn(p, ray.xz / max(0.22, -ray.y));
    vec3 blind = (vec3(0.03, 0.055, 0.07) + uAuroraTintIce * 0.03) * (0.8 + 0.4 * noise(p * 3.0));
    col += mix(under, blind, milky * 0.8) * (1.0 - fresnel);
    float ragged = vOut + (noise(p * 0.8) - 0.5) * 0.22 + (noise(p * 3.1) - 0.5) * 0.07;
    float rim = smoothstep(0.62, 0.84, ragged);
    float cover = max(windblown(p), rim);
    // Snow glitters close to, where single grains turn the moon back
    float near = 1.0 - smoothstep(3.0, 9.0, length(vWorld - cameraPosition));
    float glint = step(0.986, hash21(floor(p * 160.0))) * near;
    vec3 snow = (vec3(0.16, 0.21, 0.29) + uAuroraTintIce * 0.11) * (0.82 + 0.3 * noise(p * 5.0) + 0.12 * noise(p * vec2(8.0, 40.0)) + glint);
    col = mix(col, snow, cover);
    // Snow on the ice turns into snow on the ground
    gl_FragColor = vec4(col, 1.0 - smoothstep(0.80, 0.95, ragged));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function Lake() {
  const geometry = useMemo(() => iceGeometry(), [])
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG.replace('varying vec2 vFlat;', 'varying vec2 vFlat;\n  uniform vec3 uAuroraTintIce;'), uniforms: { ...worldUniforms, uAuroraTintIce: worldUniforms.uAuroraTint }, transparent: true, depthWrite: false }),
    []
  )
  const ridges = useMemo(() => ({ geometry: ridgeGeometry(), material: ridgeMaterial() }), [])
  return (
    <group position={[LAKE_X, levelOf('lake') + ICE, LAKE_Z]}>
      <mesh geometry={geometry} material={material} raycast={() => null} />
      <mesh geometry={ridges.geometry} material={ridges.material} raycast={() => null} castShadow />
    </group>
  )
}
