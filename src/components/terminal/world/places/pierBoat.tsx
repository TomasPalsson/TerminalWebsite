'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import { meshesOf, useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { sitDown } from '../seat'
import { SEA_LEVEL, smoothstep } from '../terrain'
import { fittingParts, BOW_CLEAT, BOW_LANTERN, KEEL, STERN_CLEAT } from './pierHull'
import { BOAT, MOORINGS, TOP } from './pierLayout'
import { BOAT_SHIFT } from './pierLight'
import { BOW_LINE, STERN_LINE } from './pierLines'
import { weathered } from './pierLook'
import { boatGeometry } from './pierModels'
import type { Strand } from './pierStrand'

/** How the boat lies at time t: swell, a slow yaw, and every nine seconds the line draws taut and lets go */
export function boatPose(t: number, out: { x: number; y: number; z: number; roll: number; pitch: number; yaw: number }) {
  const p = (t / 9) % 1
  const tug = smoothstep(0, 0.72, p) * (1 - smoothstep(0.72, 0.8, p))
  const snap = p > 0.72 ? Math.exp(-(p - 0.72) * 22) * Math.sin((p - 0.72) * 90) : 0
  out.z = 0.2 * tug
  out.x = 0.03 * Math.sin(t * 0.23)
  out.y = 0.018 * Math.sin(t * 1.1) + 0.008 * Math.sin(t * 2.3)
  out.roll = 0.03 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 1.7 + 1) + 0.025 * snap
  out.pitch = 0.016 * Math.sin(t * 0.7 + 2) - 0.02 * tug
  out.yaw = 0.03 * Math.sin(t * 0.31) + 0.02 * tug
}

const POSE = { x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 }
const CLEAT = new THREE.Vector3()
const MOOR = MOORINGS.map(({ x, z }) => new THREE.Vector3(x, TOP + 0.5, z))
const SLACK = [0.2, 0.9]
const CLEATS = [BOW_CLEAT, STERN_CLEAT]
/** Line lengths: the distance at rest and some to spare */
const LENGTHS = CLEATS.map((c, i) => MOOR[i].distanceTo(CLEAT.set(BOAT.x + c[0], SEA_LEVEL + c[1], BOAT.z + c[2])) + SLACK[i])

/** The rowing boat on its lines, rocking; touching it sits you down in it */
export function PierBoat({ lines }: { lines: Strand }) {
  const group = useRef<THREE.Group>(null)
  const { scene } = useCreature('rowboat')
  const hull = useMemo(() => boatGeometry(scene, KEEL, fittingParts()), [scene])
  // Old paint, wet to above the waterline, snow lying in the bottom and on the thwarts
  const skin = useMemo(() => weathered(meshesOf(scene)[0].material as THREE.MeshStandardMaterial, { tint: [1.5, 1.6, 1.65], snow: 0.5, waterline: 0.03, fitted: true }, 'boat'), [scene])
  const lamp = useMemo<Lamp>(() => ({ at: [BOAT.x + BOW_LANTERN[0], SEA_LEVEL + BOW_LANTERN[1] + 0.08, BOAT.z + BOW_LANTERN[2]], color: '#ffad5c', intensity: 2.2, distance: 6, level: () => 0.92 }), [])
  useLamp(lamp)
  useEffect(
    () => () => {
      hull.dispose()
      skin.dispose()
      BOAT_SHIFT.value.set(0, 0, 0)
    },
    [hull, skin]
  )

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    boatPose(t, POSE)
    g.position.set(BOAT.x + POSE.x, SEA_LEVEL - 0.02 + POSE.y, BOAT.z + POSE.z)
    g.rotation.set(POSE.pitch, POSE.yaw, POSE.roll)
    BOAT_SHIFT.value.set(POSE.x, POSE.y - 0.02, POSE.z)
    CLEATS.forEach((cleat, i) => {
      CLEAT.set(...cleat).applyEuler(g.rotation).add(g.position)
      const gap = MOOR[i].distanceTo(CLEAT)
      lines.update(i === 0 ? BOW_LINE : STERN_LINE, MOOR[i], CLEAT, 0.62 * Math.sqrt(Math.max(0, LENGTHS[i] ** 2 - gap ** 2)))
    })
  })

  return (
    <>
      <Touchable touch={{ label: 'Rowing boat · sit down', act: () => sitDown(BOAT.x, SEA_LEVEL + 0.82, BOAT.z + 0.35), fx: 'thud' }}>
        <group ref={group} position={[BOAT.x, SEA_LEVEL, BOAT.z]} userData={{ moving: true }}>
          <mesh geometry={hull} material={skin} receiveShadow />
        </group>
      </Touchable>
    </>
  )
}
