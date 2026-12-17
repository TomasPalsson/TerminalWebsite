'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import { seededRandom } from '../random'
import { useReaction } from '../useReaction'
import { box, rod, tube, type Part } from './geometry'
import { solid } from './Solid'

const WIDTH = 0.6
const DEPTH = 0.62
export const RACK_HEIGHT = 1.16
const FRONT = DEPTH / 2
const INNER = 0.48
/** One rack unit */
const U = 0.0445

type Unit = { kind: 'patch' | 'switch' | 'server' | 'storage' | 'blank'; units: number }
/** Top to bottom */
const STACK: Unit[] = [
  { kind: 'patch', units: 1 }, { kind: 'switch', units: 1 }, { kind: 'blank', units: 1 }, { kind: 'switch', units: 1 },
  { kind: 'server', units: 2 }, { kind: 'server', units: 2 }, { kind: 'blank', units: 1 }, { kind: 'storage', units: 4 },
  { kind: 'server', units: 2 }, { kind: 'storage', units: 4 }, { kind: 'blank', units: 1 }, { kind: 'blank', units: 3 },
]

type Light = { at: [number, number, number]; color: string; rate: number }

const faceplate = (y: number, units: number, color: string): Part => ({ shape: box(INNER, units * U - 0.002, 0.02, 0.002), color, at: [0, y, FRONT - 0.04] })

function unitParts({ kind, units }: Unit, y: number): Part[] {
  const z = FRONT - 0.029
  if (kind === 'blank') return [faceplate(y, units, '#17181b')]
  if (kind === 'patch' || kind === 'switch') {
    const ports = Array.from({ length: 24 }, (_, i): Part => ({ shape: box(0.011, 0.01, 0.003, 0.0005), color: '#050506', at: [-0.17 + (i % 12) * 0.0165 + Math.floor((i % 12) / 6) * 0.006, y + (i < 12 ? 0.0075 : -0.0065), z] }))
    return [faceplate(y, units, kind === 'patch' ? '#222428' : '#3b4148'), ...ports]
  }
  const bays = kind === 'storage' ? { columns: 4, rows: 3 } : { columns: 4, rows: 1 }
  const bayW = kind === 'storage' ? 0.108 : 0.085
  const bayH = (units * U - 0.012) / bays.rows
  return [
    faceplate(y, units, '#26282c'),
    ...Array.from({ length: bays.columns * bays.rows }, (_, i): Part[] => {
      const x = -0.175 + (i % bays.columns) * (bayW + 0.006)
      const by = y + units * U * 0.5 - 0.006 - bayH * (Math.floor(i / bays.columns) + 0.5)
      return [
        { shape: box(bayW, bayH - 0.005, 0.008, 0.002), color: '#34373c', at: [x, by, z + 0.002] },
        { shape: box(bayW * 0.7, 0.004, 0.006, 0.001), color: '#7a7f87', at: [x - bayW * 0.08, by - bayH * 0.22, z + 0.006] },
      ]
    }).flat(),
  ]
}

/** Centre height of each unit in the stack */
function unitHeights(): number[] {
  let y = RACK_HEIGHT - 0.06
  return STACK.map(({ units }) => {
    const centre = y - (units * U) / 2
    y -= units * U
    return centre
  })
}

const HEIGHTS = unitHeights()

const CABLE_COLORS = ['#2f6fd0', '#e0a92a', '#2f9d58', '#c53a2c', '#8f959d']

function patchCables(): Part[] {
  const random = seededRandom(11)
  const from = HEIGHTS[0]
  return Array.from({ length: 15 }, (_, i): Part => {
    const x = -0.17 + Math.floor(random() * 12) * 0.0165
    const x2 = -0.17 + Math.floor(random() * 12) * 0.0165
    const to = HEIGHTS[i % 2 ? 1 : 3]
    const z = FRONT - 0.026
    const bulge = 0.035 + random() * 0.03
    return { shape: tube([[x, from, z], [x, from - 0.006, z + bulge * 0.7], [(x + x2) / 2 + (random() - 0.5) * 0.05, (from + to) / 2 - 0.03, z + bulge], [x2, to + 0.004, z + bulge * 0.7], [x2, to, z]], 0.0026, 6), color: CABLE_COLORS[i % CABLE_COLORS.length] }
  })
}

function rackParts(): Part[] {
  const posts = [-1, 1].flatMap((x) => [-1, 1].map((z): Part => ({ shape: box(0.045, RACK_HEIGHT - 0.06, 0.045), color: '#1b1c20', at: [x * (WIDTH / 2 - 0.0225), RACK_HEIGHT / 2 + 0.015, z * (DEPTH / 2 - 0.0225)] })))
  return [
    ...posts,
    ...[0.05, RACK_HEIGHT - 0.0175].map((y): Part => ({ shape: box(WIDTH, 0.035, DEPTH, 0.005), color: '#1b1c20', at: [0, y, 0] })),
    ...[-1, 1].map((x): Part => ({ shape: box(0.004, RACK_HEIGHT - 0.1, DEPTH - 0.1), color: '#121316', at: [x * (WIDTH / 2 - 0.012), RACK_HEIGHT / 2 + 0.01, 0] })),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z): Part => ({ shape: rod(0.018, 0.034), color: '#0c0c0d', at: [x * 0.25, 0.017, z * 0.25] }))),
    ...STACK.flatMap((unit, i) => unitParts(unit, HEIGHTS[i])),
    ...patchCables(),
  ]
}

/** Every status light in the rack, with how fast its traffic flickers (0 = steady) */
function rackLights(): Light[] {
  const random = seededRandom(23)
  const z = FRONT - 0.026
  return STACK.flatMap(({ kind, units }, i): Light[] => {
    const y = HEIGHTS[i]
    if (kind === 'switch') return Array.from({ length: 24 }, (_, p) => ({ at: [-0.17 + (p % 12) * 0.0165 + Math.floor((p % 12) / 6) * 0.006, y + (p < 12 ? 0.0155 : -0.0145), z], color: random() > 0.25 ? '#35ff7a' : '#ffb02e', rate: 4 + random() * 14 }))
    if (kind === 'server') return [0, 1, 2, 3].flatMap((b) => [{ at: [-0.14 + b * 0.091, y + 0.028, z + 0.004], color: '#35ff7a', rate: random() * 9 }, { at: [0.215, y + 0.024 - b * 0.014, z], color: b === 3 ? '#3aa0ff' : '#35ff7a', rate: b === 3 ? 0 : 6 + random() * 8 }] as Light[])
    if (kind === 'storage') return Array.from({ length: 12 }, (_, b) => ({ at: [-0.13 + (b % 4) * 0.114, y + units * U * 0.5 - 0.012 - Math.floor(b / 4) * 0.055, z + 0.004], color: '#3aa0ff', rate: random() > 0.5 ? 5 + random() * 12 : 0 }))
    return []
  })
}

const LIGHT_VERT = /* glsl */ `
  attribute vec3 aColor;
  attribute float aRate;
  uniform float uTime;
  uniform float uBusy;
  varying vec3 vColor;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float seed = float(gl_InstanceID);
    float on = aRate > 0.0 ? step(mix(0.45, 0.3, uBusy), hash(floor(uTime * (aRate + uBusy * 22.0)) + seed * 7.13)) : 1.0;
    vColor = aColor * mix(0.06, 2.6, on);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`
const LIGHT_FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** All the blinking happens on the graphics card, in one draw call */
function StatusLights() {
  const material = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uBusy: { value: 0 } }), [])
  const asked = useReaction('rack')
  const mesh = useMemo(() => {
    const lights = rackLights()
    const g = new THREE.PlaneGeometry(0.005, 0.0034)
    const color = new THREE.Color()
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(lights.flatMap((l) => color.set(l.color).toArray())), 3))
    g.setAttribute('aRate', new THREE.InstancedBufferAttribute(new Float32Array(lights.map((l) => l.rate)), 1))
    const matrices = lights.map((l) => new THREE.Matrix4().makeTranslation(...l.at))
    return { geometry: g, matrices }
  }, [])
  const place = (instanced: THREE.InstancedMesh | null) => {
    if (!instanced) return
    mesh.matrices.forEach((m, i) => instanced.setMatrixAt(i, m))
    instanced.instanceMatrix.needsUpdate = true
  }
  useFrame(({ clock }) => {
    if (!material.current) return
    material.current.uniforms.uTime.value = clock.getElapsedTime()
    material.current.uniforms.uBusy.value = asked.current < 2.5 ? 1 : 0
  })
  return (
    <instancedMesh ref={place} args={[mesh.geometry, undefined, mesh.matrices.length]} frustumCulled={false} raycast={() => null}>
      <shaderMaterial ref={material} vertexShader={LIGHT_VERT} fragmentShader={LIGHT_FRAG} uniforms={uniforms} />
    </instancedMesh>
  )
}

const Rack = solid(rackParts, { roughness: 0.5, metalness: 0.35 })

/** Half-height homelab rack in the corner by the window */
export function ServerRack() {
  return (
    <group position={[2.74, ROOM.floorY, -0.4]} rotation={[0, -0.28, 0]}>
      <Rack />
      <StatusLights />
    </group>
  )
}
