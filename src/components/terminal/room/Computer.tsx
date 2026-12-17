'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { reactions } from '../reactions'
import { usePaintedTexture } from '../RoomExhibits'
import { BADGES, COMPUTER_LIGHTS, buildComputer } from './computerParts'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { grainTexture } from './geometry'

/** Brushed plate with the maker's stripes */
const paintBadge = (text: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  const metal = ctx.createLinearGradient(0, 0, 0, h)
  metal.addColorStop(0, '#8d8b84')
  metal.addColorStop(0.5, '#c9c6bb')
  metal.addColorStop(1, '#77756e')
  ctx.fillStyle = metal
  ctx.fillRect(0, 0, w, h)
  ;['#2f7d4f', '#d9a514', '#c8471c', '#3a5fa8'].forEach((color, i) => {
    ctx.fillStyle = color
    ctx.fillRect(h * 0.22, h * (0.2 + i * 0.16), h * 0.62, h * 0.1)
  })
  ctx.fillStyle = '#1b1a17'
  ctx.font = `700 ${h * 0.42}px "JetBrains Mono", monospace`
  ctx.textBaseline = 'middle'
  ctx.fillText(text, h * 1.1, h * 0.54)
}

function Badge({ text, at, width }: { text: string; at: readonly [number, number, number]; width: number }) {
  const texture = usePaintedTexture(512, 80, useMemo(() => paintBadge(text), [text]))
  return (
    <mesh position={[...at]}>
      <planeGeometry args={[width, (width * 80) / 512]} />
      <meshStandardMaterial map={texture} metalness={0.1} roughness={0.5} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={0.12} />
    </mesh>
  )
}

/** A light whose level is asked for every frame */
function Led({ at, color, level }: { at: readonly [number, number, number]; color: string; level: (t: number) => number }) {
  const material = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (material.current) material.current.emissiveIntensity = level(clock.getElapsedTime())
  })
  return (
    <mesh position={[...at]}>
      <boxGeometry args={[0.009, 0.0042, 0.002]} />
      <meshStandardMaterial ref={material} color="#111" emissive={color} emissiveIntensity={0} />
    </mesh>
  )
}

/** Disk chatter: bursts now and then, and whenever the terminal prints */
function useDiskLight(power: boolean) {
  const seen = useRef(reactions.screen)
  const busyUntil = useRef(0)
  return (t: number) => {
    if (reactions.screen !== seen.current) {
      seen.current = reactions.screen
      busyUntil.current = t + 0.5
    }
    const idleBurst = Math.sin(t * 0.7) > 0.82
    return power && (t < busyUntil.current || idleBurst) && Math.sin(t * 61) + Math.sin(t * 37) > 0 ? 5 : 0.1
  }
}

/** The machine itself: a desktop unit with twin floppy drives and a monochrome monitor on a swivel foot */
export default function Computer({ power }: { power: boolean }) {
  const geometry = useMemo(() => buildComputer(), [])
  const disk = useDiskLight(power)
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.62} bumpMap={grainTexture()} bumpScale={0.35} envMapIntensity={0.8} />
      </mesh>
      <Touchable touch={TOUCH.unit} at={[0, 0.03, 0.05]} size={[0.57, 0.17, 0.52]} />
      <Touchable touch={TOUCH.power} at={[0.135, 0.206, 0.275]} size={[0.13, 0.03, 0.03]} />
      <Touchable touch={TOUCH.sit} at={[0, 0.27, 0.06]} size={[0.6, 0.66, 0.56]} />
      <Badge text="TOMASP 286/AT" at={BADGES.unit} width={0.105} />
      <Badge text="PHOSPHOR 14" at={BADGES.monitor} width={0.085} />
      <Led at={COMPUTER_LIGHTS.monitor} color="#3dff7c" level={() => (power ? 3.5 : 0)} />
      <Led at={COMPUTER_LIGHTS.power} color="#3dff7c" level={() => (power ? 3.5 : 0)} />
      <Led at={COMPUTER_LIGHTS.disk} color="#ffae2b" level={disk} />
      <Led at={COMPUTER_LIGHTS.driveA} color="#ff3524" level={() => 0.05} />
    </group>
  )
}
