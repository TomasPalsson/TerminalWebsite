'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { WORLD_SKY } from './sky'
import { edgeAt } from './ice'
import { PLACES, levelOf } from './terrain'
import { worldUniforms } from './worldUniforms'

/** Height of the ice over the level ground of the lake bed */
const ICE = 0.03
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
/** Black ice: the sky in it, cracks and bubbles frozen at different depths under it, snow blown over it */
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

  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    vec2 p = vFlat;
    vec2 bend = vec2(noise(p * 0.7) - 0.5, noise(p * 0.7 + 9.0) - 0.5) * 0.035 + vec2(noise(p * 9.0) - 0.5, noise(p * 9.0 + 5.0) - 0.5) * 0.008;
    vec3 n = normalize(vec3(bend.x, 1.0, bend.y));
    vec3 r = reflect(ray, n);
    r.y = abs(r.y) + 0.003;
    float fresnel = 0.09 + 0.91 * pow(1.0 - max(dot(-ray, n), 0.0), 3.5);
    vec3 col = heavens(normalize(r)) * fresnel;
    vec3 deep = vec3(0.004, 0.020, 0.030) + uAuroraTintIce * 0.02;
    vec3 under = deep;
    // Three sheets of flaws, each further down: they slide against each other as you pass
    for (int k = 0; k < 3; k++) {
      float depth = 0.06 + float(k) * 0.17;
      vec2 q = p + ray.xz / max(0.15, -ray.y) * depth;
      // Jagged, and only here and there as wide as a finger
      vec2 w = q + (vec2(noise(q * 2.3), noise(q * 2.3 + 8.0)) - 0.5) * 0.5 + (vec2(noise(q * 11.0), noise(q * 11.0 + 4.0)) - 0.5) * 0.07;
      float wide = 0.004 + 0.022 * pow(noise(q * 0.9 + 2.0), 3.0);
      float big = smoothstep(wide * 2.2, wide * 0.4, crack(w * vec2(0.22, 0.4) + float(k) * 7.3)) * smoothstep(0.25, 0.5, noise(q * 0.21 + float(k) * 5.0));
      float fine = smoothstep(0.022, 0.0, crack(w * 1.3 + float(k) * 3.1)) * smoothstep(0.45, 0.7, noise(q * 0.5 + float(k)));
      vec2 b = q * 6.5; vec2 bc = floor(b);
      float bubble = step(0.82, hash21(bc + float(k) * 31.0)) * smoothstep(0.34, 0.26, length(fract(b) - 0.5 - 0.25 * (vec2(hash21(bc + 1.0), hash21(bc + 2.0)) - 0.5))) * smoothstep(0.4, 0.75, noise(q * 0.35 + 3.0));
      under += (vec3(0.40, 0.62, 0.70) * (big * 0.55 + fine * 0.22) + vec3(0.55, 0.72, 0.78) * bubble * 0.4) * (1.0 - float(k) * 0.28) * 0.34;
    }
    col += under * (1.0 - fresnel);
    float blown = smoothstep(0.54, 0.72, fbm(p * vec2(0.16, 0.5) + 2.0)) * 0.85;
    float ragged = vOut + (noise(p * 0.8) - 0.5) * 0.22 + (noise(p * 3.1) - 0.5) * 0.07;
    float rim = smoothstep(0.62, 0.84, ragged);
    vec3 snow = vec3(0.16, 0.21, 0.29) + uAuroraTintIce * 0.11;
    col = mix(col, snow * (0.85 + 0.3 * noise(p * 5.0)), max(blown, rim));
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
  return <mesh geometry={geometry} material={material} position={[LAKE_X, levelOf('lake') + ICE, LAKE_Z]} raycast={() => null} />
}
