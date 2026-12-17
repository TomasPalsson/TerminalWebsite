'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM, WINDOW } from '../exhibits'
import { useSceneStore } from '../sceneStore'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { box, rod, type Part } from './geometry'
import { solid } from './Solid'

const ROD_Y = WINDOW.y + WINDOW.height / 2 + 0.07
const ROD_Z = ROOM.minZ + 0.13
const HEIGHT = ROD_Y - ROOM.floorY - 0.03
const WIDTH = 0.6
/** Centre of each drawn-back curtain: it covers the window's edge but not the certificate beside it */
const CENTRE_X = 2.03
const PLEATS = 9

/** Heavy cloth: tight pleats at the rod that wander and open up on the way down */
function clothGeometry(seed: number): THREE.BufferGeometry {
  const columns = 150
  const rows = 34
  const g = new THREE.PlaneGeometry(1, 1, columns, rows)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5
    const down = 0.5 - p.getY(i)
    const phase = u * PLEATS * Math.PI * 2 + Math.sin(down * 2.6 + seed) * 0.7 * down
    const fold = Math.sin(phase + Math.sin(phase) * 0.35)
    const depth = 0.026 + down * 0.022 + Math.sin(u * 9 + seed * 3) * 0.006
    const gather = 1 - 0.1 * Math.sin(Math.min(1, down * 1.15) * Math.PI)
    p.setXYZ(i, (u - 0.5) * WIDTH * gather + Math.cos(phase) * 0.007, -down * HEIGHT, fold * depth + Math.sin(u * 4 + down * 3 + seed) * 0.012 * down)
  }
  g.computeVertexNormals()
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 130)
  return g
}

let weave: THREE.CanvasTexture | null = null

/** Over-and-under linen threads, as a bump map */
function weaveTexture(): THREE.CanvasTexture {
  if (weave) return weave
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#555'
  ctx.fillRect(0, 0, 64, 64)
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#c8c8c8' : '#9a9a9a'
      ctx.fillRect(x * 16 + 2, y * 16 + ((x + y) % 2 ? 1 : 4), 12, (x + y) % 2 ? 14 : 8)
    }
  }
  weave = new THREE.CanvasTexture(canvas)
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping
  weave.anisotropy = 8
  return weave
}

function railParts(): Part[] {
  const half = CENTRE_X + WIDTH / 2 + 0.03
  const along: [number, number, number] = [0, 0, Math.PI / 2]
  const rings = [-1, 1].flatMap((side) =>
    Array.from({ length: PLEATS }, (_, i): Part => ({ shape: new THREE.TorusGeometry(0.02, 0.0028, 8, 20), color: '#2a2622', at: [side * CENTRE_X + (i / (PLEATS - 1) - 0.5) * (WIDTH - 0.06), ROD_Y - 0.004, ROD_Z], turn: [0, Math.PI / 2, 0] }))
  )
  return [
    { shape: rod(0.012, half * 2, 20), color: '#2a2622', at: [0, ROD_Y, ROD_Z], turn: along },
    ...[-half, half].map((x): Part => ({ shape: new THREE.SphereGeometry(0.024, 24, 18), color: '#2a2622', at: [x, ROD_Y, ROD_Z] })),
    ...[-half + 0.05, half - 0.05].map((x): Part => ({ shape: box(0.018, 0.018, ROD_Z - ROOM.minZ), color: '#2a2622', at: [x, ROD_Y, (ROD_Z + ROOM.minZ) / 2] })),
    ...rings,
  ]
}

const Rail = solid(railParts, { roughness: 0.4, metalness: 0.6 })

/** Outer edge of a curtain, which stays put while the rest is drawn */
const OUTER = CENTRE_X + WIDTH / 2

/** One curtain; drawn, it reaches a little past the middle of the window */
function Curtain({ geometry, side }: { geometry: THREE.BufferGeometry; side: 1 | -1 }) {
  const cloth = useRef<THREE.Group>(null)
  const drawn = useSceneStore((s) => s.curtains)
  useFrame((_, delta) => {
    if (!cloth.current) return
    const stretch = THREE.MathUtils.damp(cloth.current.scale.x, drawn ? (OUTER + 0.03) / WIDTH : 1, 2.6, delta)
    cloth.current.scale.x = stretch
    cloth.current.position.x = side * (OUTER - (stretch * WIDTH) / 2)
  })
  return (
    <group ref={cloth} position={[side * CENTRE_X, ROD_Y - 0.024, ROD_Z]}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color="#a08a70" roughness={0.95} bumpMap={weaveTexture()} bumpScale={0.8} side={THREE.DoubleSide} />
      </mesh>
      <Touchable touch={TOUCH.curtains} at={[0, -HEIGHT / 2, 0]} size={[WIDTH, HEIGHT, 0.1]} />
    </group>
  )
}

/** Linen on both sides of the window, drawn back until touched */
export function Curtains() {
  const [left, right] = useMemo(() => [clothGeometry(1.3), clothGeometry(4.1)], [])
  return (
    <group>
      <Rail />
      {[left, right].map((geometry, i) => (
        <Curtain key={i} geometry={geometry} side={i ? 1 : -1} />
      ))}
    </group>
  )
}
