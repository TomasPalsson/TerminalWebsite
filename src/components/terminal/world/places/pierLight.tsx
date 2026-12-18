'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useLamp, type Lamp } from '../lamps'
import { SEA_LEVEL } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { BOAT, LANTERNS, TOP } from './pierLayout'
import { BOW_LANTERN } from './pierHull'
import { waterSpots } from './pierDeck'
import { MUG, lanternAt } from './pierProps'
import type { Vec3 } from './pierShapes'

const VERT = /* glsl */ `
  attribute vec2 aCorner;
  attribute vec4 aInfo; // size (negative: rides with the boat), kind (0 pool on the boards, 1 halo facing you, 2 flame, 3 steam, 4 rings round a post), phase, strength
  uniform float uTime;
  uniform vec3 uBoat;
  varying vec2 vC;
  varying float vL;
  varying float vKind;
  varying float vPhase;
  void main() {
    vC = aCorner;
    vPhase = aInfo.z;
    vKind = aInfo.y;
    vL = aInfo.w * (0.9 + 0.1 * sin(uTime * 11.0 + aInfo.z) * sin(uTime * 4.7 + aInfo.z * 3.0));
    float size = abs(aInfo.x) * (aInfo.y > 1.5 ? 1.0 + 0.12 * sin(uTime * 13.0 + aInfo.z) * sin(uTime * 3.1 + aInfo.z) : 1.0);
    vec3 at = position + uBoat * step(aInfo.x, 0.0);
    if (aInfo.y > 2.5) {
      // Steam: climbs, drifts, swells and thins out, each puff on its own cycle
      float life = fract(uTime * 0.2 + aInfo.z * 0.37);
      at += vec3(sin(life * 5.0 + aInfo.z) * 0.04, life * 0.45, cos(life * 4.0 + aInfo.z) * 0.03);
      size *= 0.5 + life * 1.3;
      vL = aInfo.w * (1.0 - life) * smoothstep(0.0, 0.12, life);
    }
    vec4 mv = modelViewMatrix * vec4(at, 1.0);
    if (aInfo.y < 0.5 || aInfo.y > 3.5) mv = modelViewMatrix * vec4(at + vec3(aCorner.x, 0.0, aCorner.y) * size * 0.5, 1.0);
    else mv.xy += aCorner * size * 0.5;
    gl_Position = projectionMatrix * mv;
  }
`
const FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  varying vec2 vC;
  varying float vL;
  varying float vKind;
  varying float vPhase;
  void main() {
    float d = clamp(length(vC), 0.0, 1.0);
    if (vKind > 3.5) {
      // Water lapping a post: pale rings creeping outwards
      float a = fract(d * 2.6 - uTime * 0.28 + vPhase);
      float ring = smoothstep(0.0, 0.08, a) * (1.0 - smoothstep(0.08, 0.3, a));
      float fade = pow(1.0 - d, 1.6) * smoothstep(0.1, 0.2, d * 1.1);
      gl_FragColor = vec4(vec3(0.42, 0.55, 0.6) * ring * fade * vL, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    float glow = pow(1.0 - d, mix(2.2, 3.4, min(vKind, 1.0)));
    if (vKind > 2.5) glow = pow(1.0 - d, 1.6) * 0.5;
    else if (vKind > 1.5) glow = smoothstep(1.0, 0.5, d) * 4.2 + pow(1.0 - d, 3.0) * 0.4;
    gl_FragColor = vec4(uColor * glow * vL, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** How far the boat has drifted from where it lies at rest; the boat moves it, the pools that ride with it follow */
export const BOAT_SHIFT = { value: new THREE.Vector3() }

export type Pool = { at: Vec3; size: number; kind: 0 | 1 | 2 | 3 | 4; strength: number }

/** Quads for many glows at once: the pools on the boards and halos round the flames, in a single draw call */
export function poolGeometry(pools: Pool[]): THREE.BufferGeometry {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
  const g = new THREE.BufferGeometry()
  const position = new Float32Array(pools.length * 12)
  const corner = new Float32Array(pools.length * 8)
  const info = new Float32Array(pools.length * 16)
  pools.forEach((p, i) => {
    corners.forEach(([cx, cy], k) => {
      position.set(p.at, (i * 4 + k) * 3)
      corner.set([cx, cy], (i * 4 + k) * 2)
      info.set([p.size, p.kind, i * 1.9, p.strength], (i * 4 + k) * 4)
    })
  })
  g.setAttribute('position', new THREE.BufferAttribute(position, 3))
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4))
  g.setIndex(pools.flatMap((_, i) => [i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3]))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...pools[0].at), 400)
  return g
}

export function PoolMesh({ pools, color }: { pools: Pool[]; color: string }) {
  const geometry = useMemo(() => poolGeometry(pools), [pools])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: { uTime: worldUniforms.uTime, uBoat: BOAT_SHIFT, uColor: { value: new THREE.Color(color) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [color]
  )
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={() => null} />
}

const RINGS: Pool[] = waterSpots().map(([x, z]) => ({ at: [x, SEA_LEVEL + 0.014, z], size: 1.9, kind: 4, strength: 1 }))

const STEAM: Pool[] = Array.from({ length: 5 }, () => ({ at: [MUG[0], MUG[1] + 0.1, MUG[2]], size: 0.3, kind: 3, strength: 0.14 }))

/** The bow lantern's pool, halo and flame: negative sizes make them ride with the boat */
const BOAT_POOLS: Pool[] = [
  { at: [BOAT.x + BOW_LANTERN[0], SEA_LEVEL + BOW_LANTERN[1] - 0.08, BOAT.z + BOW_LANTERN[2]], size: -2.6, kind: 0, strength: 0.3 },
  { at: [BOAT.x + BOW_LANTERN[0], SEA_LEVEL + BOW_LANTERN[1] + 0.07, BOAT.z + BOW_LANTERN[2]], size: -0.9, kind: 1, strength: 0.45 },
  { at: [BOAT.x + BOW_LANTERN[0], SEA_LEVEL + BOW_LANTERN[1] + 0.06, BOAT.z + BOW_LANTERN[2]], size: -0.15, kind: 2, strength: 1 },
]

const POOLS: Pool[] = LANTERNS.flatMap((_, i): Pool[] => {
  const [x, y, z] = lanternAt(i)
  return [
    { at: [x, TOP + 0.075, z], size: 4.6, kind: 0, strength: 0.26 },
    { at: [x, y, z], size: 1.1, kind: 1, strength: 0.5 },
    { at: [x, y - 0.02, z], size: 0.13, kind: 2, strength: 1 },
  ]
}).concat(STEAM, RINGS, BOAT_POOLS)

const flicker = (seed: number) => () => 0.9 + 0.1 * Math.sin(performance.now() * 0.011 + seed) * Math.sin(performance.now() * 0.0047 + seed * 3)

function PierLamp({ index }: { index: number }) {
  const lamp = useMemo<Lamp>(() => ({ at: lanternAt(index), color: '#ffad5c', intensity: 2.8, distance: 8, level: flicker(index * 1.9) }), [index])
  useLamp(lamp)
  return null
}

/** The lanterns' flames, their pools of light, and the lamps that do the lighting */
export function PierLights() {
  return (
    <>
      {LANTERNS.map((_, i) => (
        <PierLamp key={i} index={i} />
      ))}
      <PoolMesh pools={POOLS} color="#ff9a45" />
    </>
  )
}
