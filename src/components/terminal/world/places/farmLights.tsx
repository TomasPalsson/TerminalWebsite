'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import type { Glowing } from './farmHouses'
import { FX, FZ, SPOTS, ground } from './farmLayout'
import type { FarmLight } from './farmLight'
import { at } from './farmParts'

/** Kinds: 0 window pane, 1 lantern flame, 2 pool under a window, 3 pool under the lantern. All additive, so one draw call. */
const VERT = /* glsl */ `
  attribute float aKind;
  uniform float uLantern, uStir, uFlicker;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vPool;
  void main() {
    vUv = uv;
    vPool = aKind > 1.5 ? 1.0 : 0.0;
    float level = 1.0;
    vec3 tint = vec3(1.0);
    // Windows glow warm and wavering; the flame is white-hot in the middle of its glass
    if (aKind < 0.5) { level = 0.85 + 0.15 * uFlicker + uStir * 0.9; tint = vec3(3.2, 1.7, 0.7); }
    else if (aKind < 1.5) { level = uLantern * (0.8 + 0.4 * uFlicker); tint = vec3(5.0, 2.8, 1.0); }
    else if (aKind < 2.5) { level = 0.2 + 0.03 * uFlicker + uStir * 0.2; tint = vec3(1.0, 0.55, 0.22); }
    else { level = uLantern * 0.26 * (0.85 + 0.3 * uFlicker); tint = vec3(1.0, 0.6, 0.26); }
    vColor = tint * level;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vPool;
  void main() {
    float d = clamp(length((vUv - 0.5) * 2.0), 0.0, 1.0);
    gl_FragColor = vec4(vPool > 0.5 ? vColor * pow(1.0 - d, 2.2) : vColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function withKinds(geometry: THREE.BufferGeometry, kind: number): THREE.BufferGeometry {
  geometry.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(kind), 1))
  return geometry
}

/** Lit panes and the lantern's flame, as one mesh */
function panesGeometry(items: Glowing[]): THREE.BufferGeometry {
  const parts = items.map(({ kind, size, position }) => {
    const g = withKinds(kind === 0 ? new THREE.BoxGeometry(...size) : new THREE.SphereGeometry(size[0], 8, 6).scale(1, 1.6, 1), kind)
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.5), 2))
    return g.translate(...position)
  })
  return mergeAll(parts)
}

/** Pools of light on the snow below the lit windows and the lantern, as one mesh */
function poolsGeometry(items: Glowing[]): THREE.BufferGeometry {
  const parts = items.map(({ kind, position }) => {
    const [w, h] = kind === 0 ? [2.8, 1.8] : [3.6, 3.6]
    const [x, z] = kind === 0 ? [position[0] - 1.0, position[2]] : [position[0], position[2]]
    const g = withKinds(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), kind + 2)
    return g.translate(x, ground(x - FX, z - FZ) + 0.07, z)
  })
  return mergeAll(parts)
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = new THREE.BufferGeometry()
  const keys = Object.keys(parts[0].attributes)
  keys.forEach((name) => {
    const size = parts[0].attributes[name].itemSize
    const all = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].count, 0) * size)
    let offset = 0
    parts.forEach((g) => {
      all.set(g.attributes[name].array, offset)
      offset += g.attributes[name].array.length
    })
    merged.setAttribute(name, new THREE.BufferAttribute(all, size))
  })
  const index: number[] = []
  let base = 0
  parts.forEach((g) => {
    const list = g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i)
    index.push(...list.map((i) => i + base))
    base += g.attributes.position.count
  })
  merged.setIndex(index)
  return merged
}

/** What glows at the farm: lit window panes, a lantern flame, and the pools they throw on the snow */
export function FarmLights({ items, light }: { items: Glowing[]; light: FarmLight }) {
  const geometry = useMemo(() => mergeAll([panesGeometry(items), poolsGeometry(items)]), [items])
  const uniforms = useMemo(() => ({ uLantern: light.lantern, uStir: light.stir, uFlicker: light.flicker }), [light])
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    [uniforms]
  )
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  useFrame((_, dt) => light.update(worldUniforms.uTime.value, Math.min(dt, 0.1)))
  return <mesh geometry={geometry} material={material} raycast={() => null} frustumCulled={false} />
}

export const LANTERN_AT: [number, number, number] = at(SPOTS.lantern[0], SPOTS.lantern[1], SPOTS.lantern[2])
