'use client'

import React, { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { rod, mergeParts, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { FX, FZ, ground } from './farmLayout'
import { COLORS, part, shade } from './farmParts'
import type { Flock } from './farmWander'

const MAX = 3

/** A heap of loose hay: stalks fanned out from the middle, a few lying flat */
function heap(): THREE.BufferGeometry {
  const random = seededRandom(5)
  const parts: Part[] = []
  for (let k = 0; k < 170; k++) {
    const a = random() * Math.PI * 2
    const reach = Math.sqrt(random()) * 0.55
    const tilt = 0.3 + reach * 2.2 + random() * 0.5
    parts.push(part(rod(0.006, 0.36 + random() * 0.24, 4, 0.002), shade(COLORS.hay, 0.75 + random() * 0.4), [Math.cos(a) * reach * 0.8, 0.07 + (0.5 - reach) * 0.2, Math.sin(a) * reach * 0.8], [Math.sin(a) * tilt, random() * 6, -Math.cos(a) * tilt]))
  }
  return mergeParts(parts)
}

const [M, P, Q, S] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
const UP = new THREE.Vector3(0, 1, 0)

/** Hay thrown into the fold: it shrinks as the sheep eat it */
export function FarmHay({ flock }: { flock: Flock }) {
  const geometry = useMemo(() => heap(), [])
  const mesh = React.useRef<THREE.InstancedMesh>(null)
  useFrame(() => {
    const m = mesh.current
    if (!m) return
    flock.piles.forEach((pile, i) => {
      const size = Math.min(1, 0.25 + pile.left / 60)
      P.set(FX + pile.x, ground(pile.x, pile.z), FZ + pile.z)
      m.setMatrixAt(i, M.compose(P, Q.setFromAxisAngle(UP, i * 2.3), S.set(size, size * 0.8, size)))
    })
    m.count = flock.piles.length
    // Nothing thrown: no draw call at all
    m.visible = m.count > 0
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, MAX]} visible={false} frustumCulled={false} receiveShadow raycast={() => null}>
      <meshStandardMaterial vertexColors roughness={0.95} />
    </instancedMesh>
  )
}
