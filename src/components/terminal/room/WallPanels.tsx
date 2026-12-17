'use client'

import React from 'react'
import * as THREE from 'three'
import { ROOM, WINDOW } from '../exhibits'
import { useSurface } from '../surfaces'

const PITCH = 0.058
const SLAT = { w: 0.034, d: 0.024 } as const
const TOP = WINDOW.y + WINDOW.height / 2 + 0.02
const EDGE = WINDOW.x + WINDOW.width / 2 + 0.05

type Slat = { x: number; y: number; height: number }

/** Vertical battens over the whole back wall, cut short above the window */
const SLATS: Slat[] = Array.from({ length: Math.floor((ROOM.maxX - ROOM.minX) / PITCH) }, (_, i) => {
  const x = ROOM.minX + PITCH * (i + 0.6)
  const bottom = Math.abs(x - WINDOW.x) < EDGE ? TOP : ROOM.floorY
  return { x, y: (bottom + ROOM.ceilingY) / 2, height: ROOM.ceilingY - bottom }
})

const SLAT_GEOMETRY = new THREE.BoxGeometry(SLAT.w, 1, SLAT.d)

/** Walnut battens behind the neon: they catch its glow edge by edge where a flat wall went black */
export function WallPanels() {
  const walnut = useSurface('walnut', [0.12, 1.6])
  const place = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return
    const m = new THREE.Matrix4()
    SLATS.forEach(({ x, y, height }, i) => mesh.setMatrixAt(i, m.makeScale(1, height, 1).setPosition(x, y, ROOM.minZ + SLAT.d / 2)))
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  return (
    <instancedMesh ref={place} args={[SLAT_GEOMETRY, undefined, SLATS.length]} receiveShadow>
      <meshStandardMaterial {...walnut} color="#8f8478" roughness={0.75} />
    </instancedMesh>
  )
}
