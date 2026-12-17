'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { box, mergeParts, rod } from '../room/geometry'
import { useSolids, type Solid } from './colliders'
import { PLACES, groundAt, type PlaceId } from './terrain'

const AT = { x: -3.6, z: 10.4 } as const
const SOLIDS: Solid[] = [{ ...AT, r: 0.12 }]
const ARMS: PlaceId[] = ['lighthouse', 'pier', 'campfire', 'spring', 'cave', 'farm', 'elfrock', 'lake', 'telescope', 'sledhill']
const ARM = { w: 1.3, h: 0.15 } as const

/** Carved and painted: the name, and how far */
function armTexture(id: PlaceId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 560
  canvas.height = 74
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#4a3322'
  ctx.fillRect(0, 0, 560, 74)
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(${i % 2 ? '20, 12, 6' : '120, 88, 60'}, 0.12)`
    ctx.fillRect(0, (i * 37) % 74, 560, 1 + (i % 3))
  }
  const metres = Math.round(Math.hypot(PLACES[id].x - AT.x, PLACES[id].z - AT.z) / 5) * 5
  ctx.fillStyle = '#f3e6c8'
  ctx.textBaseline = 'middle'
  ctx.font = '700 34px "JetBrains Mono", monospace'
  ctx.fillText(PLACES[id].name.replace(/^The /, ''), 84, 39)
  ctx.textAlign = 'right'
  ctx.font = '500 26px "JetBrains Mono", monospace'
  ctx.fillText(`${metres} m`, 480, 39)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** A board with a pointed end, its near end at the post */
function armGeometry(): THREE.BufferGeometry {
  const { w, h } = ARM
  const shape = new THREE.Shape([[-0.12, -h / 2], [w - 0.09, -h / 2], [w, 0], [w - 0.09, h / 2], [-0.12, h / 2]].map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 })
  g.translate(0, 0, -0.011)
  const p = g.attributes.position
  const uv = g.attributes.uv as THREE.BufferAttribute
  // Reads left to right on both sides
  for (let i = 0; i < p.count; i++) {
    const along = (p.getX(i) + 0.12) / (w + 0.12)
    uv.setXY(i, p.getZ(i) > 0 ? along : 1 - along, p.getY(i) / h + 0.5)
  }
  return g
}

/** By the path from the door: where everything is */
export function Signpost() {
  useSolids(SOLIDS)
  const y = groundAt(AT.x, AT.z)
  const post = useMemo(() => mergeParts([
    { shape: rod(0.055, 2.75, 14, 0.045), color: '#3d2a1c', at: [0, 1.3, 0] },
    { shape: box(0.17, 0.05, 0.17, 0.02), color: '#dfe9f5', at: [0, 2.7, 0] },
  ]), [])
  const board = useMemo(() => armGeometry(), [])
  const arms = useMemo(() => ARMS.map((id, i) => ({ id, map: armTexture(id), up: 2.5 - i * 0.18, turn: Math.atan2(-(PLACES[id].z - AT.z), PLACES[id].x - AT.x) })), [])
  return (
    <group position={[AT.x, y, AT.z]}>
      <mesh geometry={post} castShadow>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      {arms.map(({ id, map, up, turn }) => (
        <mesh key={id} geometry={board} position={[0, up, 0]} rotation={[0, turn, 0]} castShadow>
          <meshStandardMaterial map={map} emissiveMap={map} emissive="#ffd9a0" emissiveIntensity={0.22} roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}
