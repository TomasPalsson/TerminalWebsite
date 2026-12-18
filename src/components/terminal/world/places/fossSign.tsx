'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { rod, type Part } from '../../room/geometry'
import { useSolids, type Solid } from '../colliders'
import { useScans } from '../scans'
import { useNearShadow } from '../shade'
import { ARM, HEEL, STRIP, armGeometry } from '../signParts'
import { groundAt } from '../terrain'
import { fine, fineLook, mergeFine } from './fineLook'
import { stone } from './starHillGeo'
import { kind } from './stoneSurface'

/**
 * A name on a post: one weathered board like the signpost's by the cabin door, nailed to a short post that stands
 * where the way to a sight begins, pointing at it. The waterfall and the geyser each have one.
 */

type Spot = { x: number; z: number }
/** How high the board hangs, and how tall the post is */
export const SIGN = { board: 1.12, post: 1.42 } as const
const SNOW = '#dfe9f5'

/** The post, its board turned by `turn`, two nails, and the snow that has settled on both */
export function nameParts(turn: number): Part[] {
  const out = (along: number, lift: number, off = 0): [number, number, number] => [Math.cos(turn) * along + Math.sin(turn) * off, SIGN.board + lift, -Math.sin(turn) * along + Math.cos(turn) * off]
  return [
    { shape: rod(0.05, SIGN.post + 0.3, 12, 0.04), color: '#4a3526', at: [0, SIGN.post / 2 - 0.15, 0] },
    { shape: stone(0.14, 0.07, 0.14, 4, true), color: SNOW, at: [0, SIGN.post, 0] },
    { shape: stone(0.42, 0.09, 0.38, 9, true), color: SNOW, at: [0.02, -0.02, 0.01] },
    fine('sign', { shape: armGeometry(0, 1), color: '#55432f', at: [0, SIGN.board, 0], turn: [0, turn, 0] }),
    ...kind('iron', [-0.035, 0.035].flatMap((y) => [-1, 1].map((side): Part => ({ shape: rod(0.007, 0.006, 6), color: '#1b1d21', at: out(0.02, y, side * 0.016), turn: [Math.PI / 2, turn, 0] })))),
    { shape: stone(0.62, 0.026, 0.034, 6, true), color: SNOW, at: out(0.6, ARM.h / 2 + 0.006), turn: [0, turn, 0] },
  ]
}

/** The name as the board's picture: white where the letters are cut, for the shader to carve and paint */
function nameTexture(name: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = STRIP.w
  canvas.height = STRIP.h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  // A soft edge, which the shader reads as the slope of the cut
  ctx.shadowColor = '#fff'
  ctx.shadowBlur = 2.5
  ctx.font = '700 40px "JetBrains Mono", monospace'
  ctx.fillText(name, STRIP.w * 0.5, STRIP.h * 0.53)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.anisotropy = 8
  return texture
}

/** A sign that stands `at` a spot of the world and points `toward` another, with `name` cut into its board */
export function NameSign({ name, at, toward }: { name: string; at: Spot; toward: Spot }) {
  const scans = useScans()
  const solids = useMemo<Solid[]>(() => [{ x: at.x, z: at.z, r: 0.1 }], [at])
  useSolids(solids)
  const shape = useMemo(() => mergeFine(nameParts(Math.atan2(-(toward.z - at.z), toward.x - at.x))), [at, toward])
  const names = useMemo(() => nameTexture(name), [name])
  const look = useMemo(() => fineLook({ scans, sign: { names, long: ARM.w + HEEL, tall: ARM.h, boards: 1, glow: 0.3 }, key: 'name-sign' }), [scans, names])
  const mesh = useNearShadow<THREE.Mesh>(at.x, at.z, 1.4, SIGN.post)
  // The picture of the name hangs on no mesh, so nobody else frees it
  useEffect(() => () => names.dispose(), [names])
  useEffect(
    () => () => {
      shape.dispose()
      look.dispose()
    },
    [shape, look]
  )
  return <mesh ref={mesh} geometry={shape} material={look} position={[at.x, groundAt(at.x, at.z), at.z]} raycast={() => null} />
}
