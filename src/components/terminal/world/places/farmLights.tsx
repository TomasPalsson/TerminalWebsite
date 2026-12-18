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
  varying vec3 vColor, vAway;
  varying float vPool, vKind;
  void main() {
    vUv = uv;
    vKind = aKind;
    vAway = position - cameraPosition;
    vPool = aKind > 1.5 ? 1.0 : 0.0;
    float level = 1.0;
    vec3 tint = vec3(1.0);
    // Windows glow warm and wavering; the flame is white-hot in the middle of its glass
    if (aKind < 0.5) { level = 0.85 + 0.15 * uFlicker + uStir * 0.9; tint = vec3(4.2, 2.6, 1.3); }
    else if (aKind < 1.5) { level = uLantern * (0.8 + 0.4 * uFlicker); tint = vec3(5.0, 2.8, 1.0); }
    else if (aKind < 2.5) { level = 0.2 + 0.03 * uFlicker + uStir * 0.2; tint = vec3(1.0, 0.55, 0.22); }
    else { level = uLantern * 0.26 * (0.85 + 0.3 * uFlicker); tint = vec3(1.0, 0.6, 0.26); }
    vColor = tint * level;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
/** The room behind a lit pane, painted in light: it slides behind the glass as you walk past, the curtains and the frost do not */
const ROOM = /* glsl */ `
  float box(vec2 p, vec2 middle, vec2 half_) {
    vec2 d = abs(p - middle) - half_;
    return 1.0 - smoothstep(0.0, 0.02, max(d.x, d.y));
  }
  vec3 room(vec2 uv, vec3 away) {
    // The far wall, three quarters of a window's width behind the glass
    vec2 q = uv - 0.5 + away.zy / max(away.x, 0.25) * 0.75;
    vec2 lamp = q - vec2(0.22, 0.02);
    vec3 wall = vec3(0.62, 0.52, 0.4) * (0.4 + 0.8 * exp(-dot(lamp, lamp) * 2.2));
    // Panelling, a beam under the ceiling, a shelf with jars, and the table the lamp stands on
    wall *= 0.86 + 0.14 * step(0.12, fract(q.x * 5.0));
    wall *= 1.0 - 0.75 * smoothstep(0.5, 0.56, q.y);
    float things = box(q, vec2(-0.34, 0.2), vec2(0.3, 0.015)) + box(q, vec2(-0.5, 0.27), vec2(0.045, 0.06)) + box(q, vec2(-0.36, 0.25), vec2(0.035, 0.04)) + box(q, vec2(-0.2, 0.29), vec2(0.05, 0.08));
    things += box(q, vec2(0.25, -0.5), vec2(0.5, 0.22)) + box(q, vec2(0.22, -0.2), vec2(0.03, 0.09));
    wall *= 1.0 - 0.82 * min(things, 1.0);
    // The lamp itself: a flame in its glass
    wall += vec3(1.3, 1.05, 0.7) * exp(-dot(lamp * vec2(1.0, 0.7), lamp * vec2(1.0, 0.7)) * 90.0);
    // Curtains tied back either side, lit through, and a lace edge along the top
    float fromMiddle = abs(uv.x - 0.5) * 2.0;
    float drape = 0.2 + 0.34 * smoothstep(0.3, 1.0, uv.y) + 0.1 * smoothstep(0.3, 0.0, uv.y);
    float cloth = max(smoothstep(1.0 - drape - 0.02, 1.0 - drape + 0.02, fromMiddle), smoothstep(0.9, 0.92, uv.y + 0.02 * cos(uv.x * 50.0)));
    vec3 seen = mix(wall, vec3(0.8, 0.6, 0.45) * (0.5 + 0.25 * sin(uv.x * 110.0) + 0.3 * uv.y), cloth);
    // Frost creeping in from the corners of the glass
    vec2 corner = abs(uv - 0.5) * 2.0;
    float grain = sin(uv.x * 71.0 + sin(uv.y * 43.0) * 2.0) * sin(uv.y * 67.0 + sin(uv.x * 37.0) * 2.0);
    float frost = smoothstep(1.05, 1.5, corner.x * corner.x + corner.y * corner.y + grain * 0.14 + (0.5 - uv.y) * 0.4);
    return mix(seen, vec3(0.42, 0.47, 0.55) * (0.6 + 0.4 * grain), frost * 0.85);
  }
`
const FRAG = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vColor, vAway;
  varying float vPool, vKind;
  ${ROOM}
  void main() {
    float d = clamp(length((vUv - 0.5) * 2.0), 0.0, 1.0);
    vec3 lit = vKind < 0.5 ? vColor * room(vUv, normalize(vAway)) : vColor;
    gl_FragColor = vec4(vPool > 0.5 ? vColor * pow(1.0 - d, 2.2) : lit, 1.0);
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
    // A pane is one sheet facing the fold, its picture running south and up; the flame is a drop of plain light
    const g = withKinds(kind === 0 ? new THREE.PlaneGeometry(size[2], size[1]).rotateY(-Math.PI / 2) : new THREE.SphereGeometry(size[0], 8, 6).scale(1, 1.6, 1), kind)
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
