'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DESK_TOP_Y } from '../exhibits'
import type { Painter } from '../roomTextures'
import { usePaintedTexture } from '../RoomExhibits'
import { box, grainTexture, loft, mergeParts, tube } from './geometry'
import { sceneStore } from '../sceneStore'
import { pressKey } from '../touchTyping'
import { FIELD, KEYS, keyAt, keyIndexFor, keyValue, type Key } from './keyboardLayout'

/** Metres per key unit */
const UNIT = 0.0252
const FIELD_W = FIELD.w * UNIT
const FIELD_D = FIELD.h * UNIT
const CASE = { w: FIELD_W + 0.06, d: FIELD_D + 0.056, h: 0.03 } as const
const CAP_HEIGHT = 0.0125
const CAP_BASE = CASE.h - 0.006
const TRAVEL = 0.0055
/** Seconds a tapped key stays down; a press shorter than this would be invisible */
const HOLD = 0.09

const TONES = { light: ['#d9d0ba', '#2b2822'], dark: ['#9c9484', '#1d1b17'], accent: ['#b8441f', '#f4e6cf'] } as const

/** Every cap's colour and legend, painted on one sheet that is projected straight down */
const paintCaps: Painter = (ctx, w, h) => {
  const px = w / FIELD.w
  ctx.fillStyle = '#8b8474'
  ctx.fillRect(0, 0, w, h)
  KEYS.forEach((key) => {
    const [cap, ink] = TONES[key.tone]
    ctx.fillStyle = cap
    ctx.fillRect(key.x * px, key.y * px, key.w * px, key.h * px)
    ctx.fillStyle = ink
    const long = key.label.length > 1
    ctx.font = `600 ${px * (long ? 0.24 : 0.38)}px "JetBrains Mono", monospace`
    ctx.textBaseline = 'middle'
    ctx.fillText(key.label, (key.x + 0.25) * px, (key.y + (long ? 0.4 : 0.42)) * px)
  })
}

/** A keycap: wide skirt, dished-looking rounded top */
function capGeometry(key: Key): THREE.BufferGeometry {
  const w = key.w * UNIT - 0.0016
  const d = key.h * UNIT - 0.0016
  const ring = (z: number, inset: number, r: number) => ({ z, w: w - inset, h: d - inset, r })
  const g = loft([ring(CAP_HEIGHT, 0.0082, 0.0024), ring(CAP_HEIGHT - 0.0009, 0.0066, 0.003), ring(0, 0, 0.0012)], { front: true }, 0.7)
  g.rotateX(-Math.PI / 2)
  g.translate((key.x + key.w / 2) * UNIT - FIELD_W / 2, CAP_BASE, (key.y + key.h / 2) * UNIT - FIELD_D / 2)
  return g
}

function buildCaps() {
  const caps = KEYS.map(capGeometry)
  let start = 0
  const ranges = caps.map((g) => {
    const range = { start, count: g.attributes.position.count }
    start += range.count
    return range
  })
  const geometry = mergeGeometries(caps)
  const { position } = geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) uv.set([position.getX(i) / FIELD_W + 0.5, 0.5 - position.getZ(i) / FIELD_D], i * 2)
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return { geometry, ranges, restY: Float32Array.from({ length: position.count }, (_, i) => position.getY(i)) }
}

function buildCase(): THREE.BufferGeometry {
  const { w, d, h } = CASE
  const body = loft(
    [
      { z: h - 0.011, w: FIELD_W + 0.008, h: FIELD_D + 0.008, r: 0.004 },
      { z: h - 0.002, w: FIELD_W + 0.01, h: FIELD_D + 0.01, r: 0.005 },
      { z: h, w: FIELD_W + 0.014, h: FIELD_D + 0.014, r: 0.006 },
      { z: h, w: w - 0.012, h: d - 0.012, r: 0.012 },
      { z: h - 0.004, w: w - 0.002, h: d - 0.002, r: 0.014 },
      { z: h * 0.5, w, h: d, r: 0.015 },
      { z: h * 0.45, w: w - 0.004, h: d - 0.004, r: 0.014 },
      { z: 0, w: w - 0.016, h: d - 0.016, r: 0.012 },
    ],
    { back: true }
  )
  body.rotateX(-Math.PI / 2)
  return mergeParts([
    { shape: body, color: '#cdbf9f' },
    { shape: box(FIELD_W + 0.006, 0.002, FIELD_D + 0.006, 0.0005), color: '#2a2721', at: [0, h - 0.011, 0] },
    // Flip-out feet
    ...[-1, 1].map((s) => ({ shape: box(0.05, 0.022, 0.006), color: '#5d574c', at: [s * (w / 2 - 0.08), -0.008, -d / 2 + 0.03] as [number, number, number] })),
  ])
}

/** Watches real (and on-screen) typing: which caps are down, and until when */
function usePressedKeys() {
  const downUntil = useRef(new Map<number, number>())
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const index = keyIndexFor(e)
      if (index !== undefined) downUntil.current.set(index, performance.now() / 1000 + HOLD)
    }
    window.addEventListener('keydown', onDown)
    return () => window.removeEventListener('keydown', onDown)
  }, [])
  return downUntil
}

/** Types the key that was clicked */
function tapKey(e: ThreeEvent<MouseEvent>) {
  e.stopPropagation()
  const { walk, film, game } = sceneStore.getState()
  if (!e.uv || e.delta > 5 || walk || film || game) return
  const key = keyAt(e.uv.x * FIELD.w, (1 - e.uv.y) * FIELD.h)
  if (key) pressKey(keyValue(key))
}
const onOver = () => {
  document.body.style.cursor = 'pointer'
}
const onOut = () => {
  document.body.style.cursor = ''
}

/** Full-size keyboard whose caps go down as you type */
export default function Keyboard() {
  const { geometry, ranges, restY } = useMemo(() => buildCaps(), [])
  const shell = useMemo(() => buildCase(), [])
  const cord = useMemo(() => mergeParts([{ shape: tube([[-0.2, 0.008, -0.09], [-0.2, -0.02, -0.15], [-0.3, -0.036, -0.26], [-0.34, -0.06, -0.5], [-0.31, -0.085, -0.75]], 0.0035), color: '#b7aa8c' }]), [])
  const legends = usePaintedTexture(2048, Math.round((2048 * FIELD.h) / FIELD.w), paintCaps)
  const downUntil = usePressedKeys()
  const caps = useRef<THREE.Mesh>(null)
  const depth = useRef(new Float32Array(KEYS.length))

  useFrame((_, delta) => {
    if (downUntil.current.size === 0 || !caps.current) return
    const now = performance.now() / 1000
    const position = caps.current.geometry.attributes.position as THREE.BufferAttribute
    downUntil.current.forEach((until, i) => {
      const goal = now < until ? TRAVEL : 0
      depth.current[i] = THREE.MathUtils.damp(depth.current[i], goal, goal ? 60 : 24, delta)
      if (!goal && depth.current[i] < 1e-5) {
        depth.current[i] = 0
        downUntil.current.delete(i)
      }
      const { start, count } = ranges[i]
      for (let v = start; v < start + count; v++) position.setY(v, restY[v] - depth.current[i])
    })
    position.needsUpdate = true
  })

  return (
    <group position={[0, DESK_TOP_Y + 0.013, 0.555]} rotation={[0.1, 0, 0]}>
      <mesh geometry={shell} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.62} bumpMap={grainTexture()} bumpScale={0.35} />
      </mesh>
      <mesh ref={caps} geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial map={legends} roughness={0.55} />
      </mesh>
      {/* A flat sheet over the caps: cheaper to point at than a hundred of them */}
      <mesh visible={false} position={[0, CAP_BASE + CAP_HEIGHT, 0]} rotation={[-Math.PI / 2, 0, 0]} onClick={tapKey} onPointerOver={onOver} onPointerOut={onOut}>
        <planeGeometry args={[FIELD_W, FIELD_D]} />
      </mesh>
      <mesh geometry={cord} castShadow>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
    </group>
  )
}
