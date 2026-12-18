'use client'

import React, { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useSolids } from './colliders'
import { fineLook, mergeFine } from './places/fineLook'
import { useScans } from './scans'
import { ARM, ARMS, AT, HEEL, SOLIDS, STRIP, signParts } from './signParts'
import { PLACES, groundAt } from './terrain'

/** Every name and how far, one strip a board: white where the letters are cut, for the shader to carve and paint */
function namesTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = STRIP.w
  canvas.height = STRIP.h * ARMS.length
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  // A soft edge, which the shader reads as the slope of the cut
  ctx.shadowColor = '#fff'
  ctx.shadowBlur = 2.5
  ARMS.forEach((id, i) => {
    const middle = i * STRIP.h + 39
    const metres = Math.round(Math.hypot(PLACES[id].x - AT.x, PLACES[id].z - AT.z) / 5) * 5
    ctx.textAlign = 'left'
    ctx.font = '700 34px "JetBrains Mono", monospace'
    ctx.fillText(PLACES[id].name.replace(/^The /, ''), 84, middle)
    ctx.textAlign = 'right'
    ctx.font = '500 26px "JetBrains Mono", monospace'
    ctx.fillText(`${metres} m`, 480, middle)
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.NoColorSpace
  texture.anisotropy = 8
  return texture
}

/** By the path from the door: where everything is */
export function Signpost() {
  useSolids(SOLIDS)
  const scans = useScans()
  const y = groundAt(AT.x, AT.z)
  const geometry = useMemo(() => mergeFine(signParts()), [])
  const names = useMemo(() => namesTexture(), [])
  const look = useMemo(() => {
    const sign = { names, long: ARM.w + HEEL, tall: ARM.h, boards: ARMS.length, glow: 0.3 }
    return fineLook({ scans, sign, key: 'signpost' })
  }, [scans, names])
  // The picture of names hangs on no mesh, so nobody else frees it
  useEffect(() => () => names.dispose(), [names])
  return <mesh geometry={geometry} material={look} position={[AT.x, y, AT.z]} castShadow />
}
