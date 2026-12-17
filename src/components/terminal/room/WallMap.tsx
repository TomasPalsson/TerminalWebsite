'use client'

import React from 'react'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import type { Painter } from '../roomTextures'
import { usePaintedTexture } from '../RoomExhibits'
import { box, type Part } from './geometry'
import { solid } from './Solid'

const SIZE: [number, number] = [0.95, 1.2]

/** Height of an invented mountain range at (x, y); contour lines are drawn where it crosses whole steps */
const height = (x: number, y: number) =>
  Math.sin(x * 3.1 + Math.sin(y * 2.3) * 1.2) * 0.9 + Math.cos(y * 4.2 - x * 1.4) * 0.7 + Math.sin(x * 7.3 + y * 5.1) * 0.28 + Math.cos(x * 11 - y * 9) * 0.1

const paintMap: Painter = (ctx, w, h) => {
  const image = ctx.createImageData(w, h)
  const levels = 7
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (dx: number, dy: number) => height(((x + dx) / w) * 2, ((y + dy) / h) * 2.5)
      const here = at(0, 0)
      const slope = Math.hypot(at(1, 0) - here, at(0, 1) - here) * levels + 1e-6
      const steps = here * levels
      const toLine = Math.abs(steps - Math.round(steps)) / slope
      const index = Math.round(steps) % 5 === 0
      const ink = Math.max(0, 1 - toLine / (index ? 1.5 : 0.9)) * (index ? 0.85 : 0.5)
      const water = here < -0.75
      const [r, g, b] = water ? [33, 66, 76] : [222, 211, 184]
      const [lr, lg, lb] = water ? [92, 138, 146] : [122, 74, 44]
      image.data.set([r + (lr - r) * ink, g + (lg - g) * ink, b + (lb - b) * ink, 255], (y * w + x) * 4)
    }
  }
  ctx.putImageData(image, 0, 0)
  ctx.strokeStyle = '#2b2a26'
  ctx.lineWidth = 5
  ctx.strokeRect(w * 0.035, w * 0.035, w * 0.93, h - w * 0.07)
  ctx.fillStyle = '#ded3b8'
  ctx.fillRect(w * 0.06, h * 0.86, w * 0.5, h * 0.1)
  ctx.fillStyle = '#2b2a26'
  ctx.font = `700 ${w * 0.052}px "JetBrains Mono", monospace`
  ctx.fillText('HÁLENDIÐ', w * 0.085, h * 0.905)
  ctx.font = `500 ${w * 0.028}px "JetBrains Mono", monospace`
  ctx.fillText('BLAÐ 14 · 1:50 000', w * 0.085, h * 0.937)
}

const Frame = solid((): Part[] => {
  const [w, h] = SIZE
  const color = '#5a3d29'
  return [
    ...[-1, 1].map((s): Part => ({ shape: box(0.035, h + 0.07, 0.035), color, at: [(s * (w + 0.035)) / 2, 0, 0] })),
    ...[-1, 1].map((s): Part => ({ shape: box(w + 0.07, 0.035, 0.035), color, at: [0, (s * (h + 0.035)) / 2, 0] })),
    { shape: new THREE.PlaneGeometry(w, h), color, at: [0, 0, -0.012] },
  ]
}, { roughness: 0.5 })

/** Framed contour map over the reading chair */
export function WallMap() {
  const texture = usePaintedTexture(608, 768, paintMap)
  return (
    <group position={[2.2, 0.72, ROOM.maxZ - 0.02]} rotation={[0, Math.PI, 0]}>
      <Frame />
      <mesh receiveShadow>
        <planeGeometry args={SIZE} />
        <meshStandardMaterial map={texture} roughness={0.85} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={0.1} />
      </mesh>
    </group>
  )
}
