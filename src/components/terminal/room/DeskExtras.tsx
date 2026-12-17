'use client'

import React, { useMemo } from 'react'
import * as THREE from 'three'
import { DESK_TOP_Y } from '../exhibits'
import type { Painter } from '../roomTextures'
import { usePaintedTexture } from '../RoomExhibits'
import { seededRandom } from '../random'
import { box, lathe, loft, rod, tube, type Part } from './geometry'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { solid } from './Solid'

/** Leather mat under the keyboard and mouse */
function matParts(): Part[] {
  const slab = loft([{ z: 0.003, w: 1.196, h: 0.386, r: 0.02 }, { z: 0.002, w: 1.2, h: 0.39, r: 0.022 }, { z: 0, w: 1.2, h: 0.39, r: 0.022 }], { front: true })
  slab.rotateX(-Math.PI / 2)
  return [{ shape: slab, color: '#1f2b29' }]
}

function mouseParts(): Part[] {
  const body = loft(
    [
      { z: 0.031, w: 0.03, h: 0.05, r: 0.014, y: -0.004 },
      { z: 0.029, w: 0.046, h: 0.078, r: 0.02, y: -0.003 },
      { z: 0.022, w: 0.058, h: 0.1, r: 0.024 },
      { z: 0.006, w: 0.064, h: 0.108, r: 0.026 },
      { z: 0, w: 0.06, h: 0.104, r: 0.025 },
    ],
    { front: true },
    1.1
  )
  body.rotateX(-Math.PI / 2)
  return [
    { shape: body, color: '#cdbf9f' },
    { shape: box(0.0012, 0.004, 0.045, 0.0004), color: '#2a2721', at: [0, 0.0265, -0.026], turn: [-0.2, 0, 0] },
    { shape: box(0.058, 0.0012, 0.0012, 0.0004), color: '#6d6553', at: [0, 0.0285, -0.004] },
    { shape: tube([[0, 0.012, -0.053], [0.005, 0.003, -0.09], [-0.05, 0.001, -0.17], [-0.12, 0, -0.27], [-0.13, 0, -0.5], [-0.135, 0, -0.78], [-0.24, 0, -0.98]], 0.0024), color: '#b7aa8c' },
  ]
}

const earCup = (side: number): Part[] => [
  { shape: rod(0.041, 0.022, 36, 0.036), color: '#1a1b1e', at: [side * 0.096, 0.2, 0], turn: [0, 0, (side * -Math.PI) / 2] },
  { shape: new THREE.TorusGeometry(0.029, 0.0125, 14, 36), color: '#3a2a20', at: [side * 0.08, 0.2, 0], turn: [0, Math.PI / 2, 0] },
  { shape: rod(0.024, 0.003, 32), color: '#a9742f', at: [side * 0.108, 0.2, 0], turn: [0, 0, Math.PI / 2] },
  { shape: rod(0.0035, 0.07, 10), color: '#b9bec7', at: [side * 0.092, 0.244, 0] },
]

/** Over-ear headphones hung on a walnut and steel stand */
function headphoneParts(): Part[] {
  const band = Array.from({ length: 13 }, (_, i): [number, number, number] => {
    const a = Math.PI * (i / 12)
    return [Math.cos(a) * 0.088, 0.262 + Math.sin(a) * 0.05, 0]
  })
  return [
    { shape: tube(band, 0.0065, 12, 48), color: '#3a2a20' },
    { shape: tube(band.map(([x, y]) => [x * 0.94, y - 0.009, 0]), 0.011, 12, 48), color: '#241a14' },
    ...earCup(-1),
    ...earCup(1),
    { shape: rod(0.06, 0.016, 48), color: '#7a5135', at: [0, 0.008, 0] },
    { shape: rod(0.007, 0.28, 20), color: '#2a2c31', at: [0, 0.15, 0] },
    { shape: box(0.1, 0.014, 0.04, 0.006), color: '#7a5135', at: [0, 0.293, 0] },
    {
      shape: tube([[0.096, 0.16, 0], [0.1, 0.06, 0.02], [0.08, 0.004, 0.05], [0, 0.004, 0.09], [-0.09, 0.004, 0.06], [-0.11, 0.004, -0.04], [-0.02, 0.004, -0.1], [0.09, 0.004, -0.05]], 0.0022),
      color: '#17181b',
    },
  ]
}

const TOKENS = ['let', 'fn', 'if', 'match', 'push', 'aurora', 'return', 'self', '=>', '{', '}', '0x1f', 'await', 'loop']

/** Fan-fold printout: green bars, sprocket holes and a page of dot-matrix code */
const paintPrintout: Painter = (ctx, w, h) => {
  const bars = 22
  ctx.fillStyle = '#ece8da'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#c6dcc4'
  for (let i = 0; i < bars; i += 2) ctx.fillRect(w * 0.07, (i / bars) * h, w * 0.86, h / bars)
  ctx.fillStyle = '#55524a'
  for (let y = 0.02; y < 1; y += 0.036) {
    ctx.beginPath()
    ctx.arc(0.03 * w, y * h, w * 0.008, 0, 7)
    ctx.arc(0.97 * w, y * h, w * 0.008, 0, 7)
    ctx.fill()
  }
  const random = seededRandom(7)
  ctx.font = `${h / bars / 2.4}px "JetBrains Mono", monospace`
  ctx.fillStyle = '#3c3a42'
  for (let line = 1; line < bars * 2 - 2; line++) {
    const indent = Math.floor(random() * 4)
    const words = Array.from({ length: 2 + Math.floor(random() * 5) }, () => TOKENS[Math.floor(random() * TOKENS.length)])
    if (random() > 0.14) ctx.fillText(words.join(' '), w * (0.1 + indent * 0.04), ((line + 0.7) / (bars * 2)) * h)
  }
}

function Printout() {
  const texture = usePaintedTexture(512, 700, paintPrintout)
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.28, 0.38, 4, 24)
    const p = g.attributes.position as THREE.BufferAttribute
    // The far end still remembers its fold
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.018 * Math.pow(Math.max(0, p.getY(i) / 0.19), 3))
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <Touchable touch={TOUCH.printout} at={[-0.93, DESK_TOP_Y + 0.002, 0.68]}>
      <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0.32]} castShadow receiveShadow>
        <meshStandardMaterial map={texture} color="#c9c4b8" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
    </Touchable>
  )
}

const PLATE: [number, number][] = [[0, 0], [0.045, 0], [0.05, 0.003], [0.085, 0.012], [0.0862, 0.0135], [0.084, 0.0145], [0.05, 0.0065], [0, 0.0055]]

const Mat = solid(matParts, { roughness: 0.72, bump: 1.4 })
const Mouse = solid(mouseParts)
const Headphones = solid(headphoneParts, { roughness: 0.5 })
const Plate = solid(() => [{ shape: lathe(PLATE, 56), color: '#8fa3a0' }], { roughness: 0.3, bump: 0 })

/** Stays on the desk when gravity goes: floating, it would swallow the keyboard standing on it */
export function DeskMat() {
  return (
    <group position={[0.1, DESK_TOP_Y, 0.565]}>
      <Mat />
    </group>
  )
}

/** The hand-made pieces on the desk. A fragment: each one drifts on its own when gravity is off. */
export function DeskExtras() {
  return (
    <>
      <Printout />
      <group position={[0.45, DESK_TOP_Y + 0.003, 0.57]} rotation={[0, -0.12, 0]}>
        <Mouse />
        {/* Its own box: the cord reaches half across the desk */}
        <Touchable touch={TOUCH.mouse} at={[0, 0.016, 0]} size={[0.07, 0.04, 0.11]} />
      </group>
      <group position={[-0.47, DESK_TOP_Y, 0.02]} rotation={[0, 0.5, 0]}>
        <Touchable touch={TOUCH.headphones}>
          <Headphones />
        </Touchable>
      </group>
      <group position={[0.86, DESK_TOP_Y, 0.76]}>
        <Plate />
      </group>
    </>
  )
}
