'use client'

import React from 'react'
import * as THREE from 'three'
import { ROOM } from '../exhibits'
import { box, rod, type Part } from './geometry'
import { solid } from './Solid'

const W = 0.94
const H = 2.06
const PAINT = '#74503a'
const PAINT_DARK = '#5c3f2d'
const BRASS = '#b08a45'

function doorParts(): Part[] {
  const panel = (x: number, y: number, w: number, h: number): Part[] => [
    { shape: box(w, h, 0.012, 0.004), color: PAINT_DARK, at: [x, y, 0.022] },
    { shape: box(w - 0.06, h - 0.06, 0.018, 0.008), color: PAINT, at: [x, y, 0.024] },
  ]
  return [
    { shape: box(W, H, 0.045, 0.003), color: PAINT, at: [0, H / 2, 0] },
    ...[-0.22, 0.22].flatMap((x) => [...panel(x, 0.5, 0.34, 0.68), ...panel(x, 1.42, 0.34, 0.94)]),
    ...[-1, 1].map((s): Part => ({ shape: box(0.09, H + 0.09, 0.07), color: '#1b1d20', at: [s * (W / 2 + 0.05), (H + 0.09) / 2, 0] })),
    { shape: box(W + 0.19, 0.09, 0.07), color: '#1b1d20', at: [0, H + 0.05, 0] },
    { shape: rod(0.026, 0.008), color: BRASS, at: [0.4, 1.02, 0.027], turn: [Math.PI / 2, 0, 0] },
    { shape: rod(0.008, 0.05), color: BRASS, at: [0.4, 1.02, 0.05], turn: [Math.PI / 2, 0, 0] },
    { shape: box(0.12, 0.016, 0.014, 0.006), color: BRASS, at: [0.35, 1.02, 0.072] },
    { shape: new THREE.TorusGeometry(0.012, 0.003, 8, 20), color: BRASS, at: [0.4, 0.92, 0.026] },
    { shape: box(0.7, 0.014, 0.42, 0.006), color: '#3a332b', at: [0, 0.007, 0.32] },
  ]
}

const Panelled = solid(doorParts, { roughness: 0.45 })

/** The way out, in the wall behind the desk chair */
export function Door() {
  return (
    <group position={[-1.35, ROOM.floorY, ROOM.maxZ - 0.025]} rotation={[0, Math.PI, 0]}>
      <Panelled />
    </group>
  )
}
