'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ROOM, WINDOW } from '../exhibits'
import { useSceneStore } from '../sceneStore'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { DISCO_COLORS } from '../RoomEffects'
import { mergeParts, rod, tube, type Part } from './geometry'

const BULBS_PER_STRAND = 15
const SAG = 0.24
/** Strands run wall to wall; the first stays behind the spot the name sign is viewed from */
const STRANDS = [1.75, 3.0, 4.2]
const WARM = new THREE.Color('#ffb566')

type Vec3 = [number, number, number]

const pointOn = (z: number, k: number): Vec3 => [
  THREE.MathUtils.lerp(ROOM.minX + 0.02, ROOM.maxX - 0.02, k),
  ROOM.ceilingY - 0.14 - SAG * 4 * k * (1 - k),
  z + Math.sin(k * 5 + z) * 0.05,
]

const SWAGS = 5
/** A lighter strand looped along the curtain rail, where the desk views can see it */
const swagPoint = (k: number): Vec3 => {
  const loop = (k * SWAGS) % 1
  return [(k - 0.5) * 3.5, WINDOW.y + WINDOW.height / 2 + 0.06 - 0.15 * 4 * loop * (1 - loop), ROOM.minZ + 0.19]
}

const CEILING_BULBS: Vec3[] = STRANDS.flatMap((z) => Array.from({ length: BULBS_PER_STRAND }, (_, i) => pointOn(z, (i + 0.5) / BULBS_PER_STRAND)))
const RAIL_BULBS: Vec3[] = Array.from({ length: 31 }, (_, i) => swagPoint((i + 0.5) / 31))

/** One circuit of bulbs and its wiring; `size` is relative to the ceiling's bulbs */
type Strand = { bulbs: Vec3[]; wires: Vec3[][]; wire: number; size: number }

const CEILING: Strand = { bulbs: CEILING_BULBS, wires: STRANDS.map((z) => Array.from({ length: 25 }, (_, i) => pointOn(z, i / 24))), wire: 0.0032, size: 1 }
const RAIL: Strand = { bulbs: RAIL_BULBS, wires: [Array.from({ length: 81 }, (_, i) => swagPoint(i / 80.001))], wire: 0.0018, size: 0.5 }

const buildWiring = ({ bulbs, wires, wire, size }: Strand): THREE.BufferGeometry =>
  mergeParts([
    ...wires.map((points): Part => ({ shape: tube(points, wire, 5, points.length * 2), color: '#0e0e0f' })),
    ...bulbs.map(([x, y, z]): Part => ({ shape: rod(0.009 * size, 0.03 * size, 8), color: '#151516', at: [x, y - 0.014 * size, z] })),
  ])

function Strand({ strand }: { strand: Strand }) {
  const { bulbs, size } = strand
  const mesh = useRef<THREE.InstancedMesh>(null)
  const wiring = useMemo(() => buildWiring(strand), [strand])
  const party = useSceneStore((s) => s.party)
  const lit = useSceneStore((s) => s.fairyLights)
  const color = useMemo(() => new THREE.Color(), [])

  const place = (instances: THREE.InstancedMesh | null) => {
    mesh.current = instances
    if (!instances) return
    const m = new THREE.Matrix4()
    bulbs.forEach(([x, y, z], i) => {
      instances.setMatrixAt(i, m.makeScale(size, 1.25 * size, size).setPosition(x, y - 0.045 * size, z))
      instances.setColorAt(i, WARM)
    })
    instances.instanceMatrix.needsUpdate = true
  }

  useFrame(({ clock }) => {
    const instances = mesh.current
    if (!instances?.instanceColor) return
    const t = clock.getElapsedTime()
    bulbs.forEach((_, i) => {
      if (!lit) color.set('#1c1712')
      else if (party) color.set(DISCO_COLORS[(i + Math.floor(t * 4)) % DISCO_COLORS.length]).multiplyScalar(2.2)
      // Each filament breathes a little on its own
      else color.copy(WARM).multiplyScalar(1.9 + Math.sin(t * 1.3 + i * 2.4) * 0.22)
      instances.setColorAt(i, color)
    })
    instances.instanceColor.needsUpdate = true
  })

  return (
    <>
      <mesh geometry={wiring}>
        <meshStandardMaterial vertexColors roughness={0.8} />
      </mesh>
      <instancedMesh ref={place} args={[undefined, undefined, bulbs.length]} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[0.019, 14, 10]} />
        <meshBasicMaterial />
      </instancedMesh>
    </>
  )
}

/** Café bulbs strung under the ceiling and along the rail; the glow is bloom, not light sources, so they cost next to nothing */
export function StringLights() {
  // Out of the shot, like the pendant, while the camera frames an exhibit
  const parked = useSceneStore((s) => !s.walk && s.focusedExhibit !== null)
  return (
    <>
      <group visible={!parked}>
        <Strand strand={CEILING} />
      </group>
      <Strand strand={RAIL} />
      <Touchable touch={TOUCH.fairyLights} at={[0, WINDOW.y + WINDOW.height / 2 - 0.02, ROOM.minZ + 0.19]} size={[3.5, 0.17, 0.05]} />
    </>
  )
}
