'use client'

import React, { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { Painter } from '../roomTextures'
import { usePaintedTexture } from '../RoomExhibits'
import { musicLevel } from '../../../utils/roomAudio'
import { useMusicPlaying } from '../RoomSound'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { box, lathe, rod, tube, type Part } from './geometry'
import { SIDEBOARD } from './placements'
import { solid } from './Solid'

const WALNUT = '#6b4630'
const STEEL = '#a9adb3'
const BLACK = '#141417'

function turntableParts(): Part[] {
  const arm: [number, number, number][] = [[0.17, 0.098, -0.11], [0.172, 0.098, 0.02], [0.15, 0.094, 0.075], [0.105, 0.088, 0.1]]
  return [
    { shape: box(0.45, 0.05, 0.35, 0.008), color: WALNUT, at: [0, 0.04, 0] },
    { shape: box(0.442, 0.008, 0.342, 0.004), color: '#b9b4a6', at: [0, 0.068, 0] },
    ...[-0.18, 0.18].flatMap((x) => [-0.13, 0.13].map((z): Part => ({ shape: rod(0.022, 0.016), color: BLACK, at: [x, 0.008, z] }))),
    { shape: rod(0.15, 0.014, 64), color: STEEL, at: [-0.045, 0.078, 0] },
    { shape: rod(0.026, 0.026), color: STEEL, at: [0.17, 0.082, -0.11] },
    { shape: rod(0.015, 0.03), color: BLACK, at: [0.17, 0.1, -0.135], turn: [Math.PI / 2, 0, 0] },
    { shape: tube(arm, 0.0035, 10), color: STEEL },
    { shape: box(0.018, 0.01, 0.03), color: BLACK, at: [0.1, 0.088, 0.105], turn: [0, -0.9, 0] },
    { shape: rod(0.012, 0.012), color: STEEL, at: [0.19, 0.078, 0.13] },
    { shape: rod(0.003, 0.016), color: STEEL, at: [-0.045, 0.094, 0] },
  ]
}

const paintRecord: Painter = (ctx, w) => {
  const c = w / 2
  const disc = (r: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(c, c, r * c, 0, Math.PI * 2)
    ctx.fill()
  }
  disc(1, '#0b0b0c')
  for (let r = 0.36; r < 0.97; r += 0.012) {
    ctx.strokeStyle = r * 100 % 14 < 1.2 ? '#050505' : '#222226'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(c, c, r * c, 0, Math.PI * 2)
    ctx.stroke()
  }
  disc(0.33, '#1f7a44')
  disc(0.3, '#e9e2cc')
  ctx.fillStyle = '#1f7a44'
  ctx.textAlign = 'center'
  ctx.font = `700 ${w * 0.042}px "JetBrains Mono", monospace`
  ctx.fillText('NORÐURLJÓS', c, c * 0.86)
  ctx.font = `500 ${w * 0.026}px "JetBrains Mono", monospace`
  ctx.fillText('33⅓ · SIDE A', c, c * 1.18)
}

/** The record turns while it is heard */
function Record() {
  const disc = useRef<THREE.Mesh>(null)
  const speed = useRef(0)
  const playing = useMusicPlaying()
  const texture = usePaintedTexture(512, 512, paintRecord)
  useFrame((_, delta) => {
    speed.current = THREE.MathUtils.damp(speed.current, playing ? 3.49 : 0, 1.5, delta)
    if (disc.current) disc.current.rotation.z -= speed.current * delta
  })
  return (
    <mesh ref={disc} position={[-0.045, 0.0865, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[0.146, 64]} />
      <meshStandardMaterial map={texture} roughness={0.32} metalness={0.1} />
    </mesh>
  )
}

function amplifierParts(): Part[] {
  const knob = (x: number, y: number, r: number): Part => ({ shape: rod(r, 0.018, 28, r * 0.94), color: STEEL, at: [x, y, 0.158], turn: [Math.PI / 2, 0, 0] })
  return [
    { shape: box(0.42, 0.13, 0.29, 0.005), color: WALNUT, at: [0, 0.073, 0] },
    { shape: box(0.4, 0.112, 0.012, 0.003), color: '#b9b4a6', at: [0, 0.073, 0.146] },
    ...[-0.17, 0.17].map((x): Part => ({ shape: rod(0.016, 0.01), color: BLACK, at: [x, 0.005, 0.1] })),
    knob(0.15, 0.08, 0.026),
    ...[-0.15, -0.108, -0.066, -0.024, 0.018, 0.06].map((x) => knob(x, 0.034, 0.0095)),
    ...Array.from({ length: 16 }, (_, i): Part => ({ shape: box(0.008, 0.002, 0.2, 0.0005), color: BLACK, at: [-0.12 + i * 0.016, 0.1385, -0.02] })),
  ]
}

const paintMeter: Painter = (ctx, w, h) => {
  ctx.fillStyle = '#ffce7a'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = ctx.fillStyle = '#2a1a08'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(w / 2, h * 1.15, h * 0.85, Math.PI * 1.22, Math.PI * 1.78)
  ctx.stroke()
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (1.22 + i * 0.056)
    ctx.strokeStyle = i > 7 ? '#b81d0c' : '#2a1a08'
    ctx.beginPath()
    ctx.moveTo(w / 2 + Math.cos(a) * h * 0.85, h * 1.15 + Math.sin(a) * h * 0.85)
    ctx.lineTo(w / 2 + Math.cos(a) * h * 0.97, h * 1.15 + Math.sin(a) * h * 0.97)
    ctx.stroke()
  }
  ctx.font = `700 ${h * 0.16}px "JetBrains Mono", monospace`
  ctx.textAlign = 'center'
  ctx.fillText('VU', w / 2, h * 0.72)
}

/** Backlit meter whose needle follows the music */
function Meter({ x, lag }: { x: number; lag: number }) {
  const face = usePaintedTexture(256, 128, paintMeter)
  const needle = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (needle.current) needle.current.rotation.z = THREE.MathUtils.damp(needle.current.rotation.z, 0.85 - musicLevel() * 1.75, lag, delta)
  })
  return (
    <group position={[x, 0.085, 0.1535]}>
      <mesh>
        <planeGeometry args={[0.09, 0.045]} />
        <meshStandardMaterial map={face} emissiveMap={face} emissive="#ffb04a" emissiveIntensity={1.5} />
      </mesh>
      <group position={[0, -0.024, 0.001]}>
        <mesh ref={needle} geometry={NEEDLE}>
          <meshBasicMaterial color="#1b0f04" />
        </mesh>
      </group>
    </group>
  )
}
const NEEDLE = new THREE.PlaneGeometry(0.0012, 0.036).translate(0, 0.021, 0)

const cone = (r: number): [number, number][] => [[0, 0.006], [r * 0.3, 0.004], [r * 0.34, -0.012], [r * 0.82, 0.002], [r * 0.92, 0.005], [r, 0.001]]

function speakerParts(): Part[] {
  const driver = (y: number, r: number): Part[] => [
    { shape: lathe(cone(r)), color: '#1c1c1f', at: [0, y, 0.104], turn: [Math.PI / 2, 0, 0] },
    { shape: new THREE.TorusGeometry(r * 1.03, 0.004, 10, 48), color: STEEL, at: [0, y, 0.104] },
  ]
  return [
    { shape: box(0.2, 0.34, 0.2, 0.006), color: WALNUT, at: [0, 0.17, 0] },
    { shape: box(0.184, 0.324, 0.006, 0.002), color: BLACK, at: [0, 0.17, 0.1] },
    ...driver(0.115, 0.07),
    ...driver(0.255, 0.028),
  ]
}

const Turntable = solid(turntableParts, { roughness: 0.4, metalness: 0.15 })
const Amplifier = solid(amplifierParts, { roughness: 0.4, metalness: 0.2 })
const Speaker = solid(speakerParts, { roughness: 0.5 })

/** Record player, amplifier and two bookshelf speakers, laid along the sideboard */
export function HiFi() {
  // Local x runs from the far speaker (+) to the near one (-) once turned to face the room
  return (
    <group position={[SIDEBOARD.x, SIDEBOARD.top, SIDEBOARD.z]} rotation={[0, Math.PI / 2, 0]}>
      <Touchable touch={TOUCH.record} at={[-0.2, 0, 0]}>
        <Turntable />
        <Record />
      </Touchable>
      <group position={[-0.68, 0, 0]}>
        <Amplifier />
        <Meter x={-0.06} lag={11} />
        <Meter x={0.045} lag={8} />
      </group>
      {[1.07, -1.06].map((x) => (
        <group key={x} position={[x, 0, 0.01]} rotation={[0, x > 0 ? -0.16 : 0.16, 0]}>
          <Speaker />
        </group>
      ))}
    </group>
  )
}
