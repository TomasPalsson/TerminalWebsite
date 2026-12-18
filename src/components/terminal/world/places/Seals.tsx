'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { useTarget, type Target } from '../targets'
import { SEA_LEVEL } from '../terrain'
import { Colony, rest, type SealEvent } from './sealsBehaviour'
import { BERTHS, REACH, SKERRY, rockAt } from './sealsLayout'
import { sealMaterial, sealPose } from './sealsMaterial'
import { dressSeal } from './sealsShape'
import { skerryGeometry, skerryMaterial } from './sealsSkerry'
import { playSeal, playWater } from './sealsSound'
import { createFoam, type Foam } from './whaleFoam'

const HERE = new THREE.Vector3(SKERRY.x, SEA_LEVEL, SKERRY.z)
/** The seconds the ripples are timed by; it only runs while the seals are on stage */
const CLOCK = { value: 0 }
const tick = (dt: number) => {
  CLOCK.value += dt
}

/** Turns what a seal just did into ripples and sound */
function react(e: SealEvent, foam: Foam, distance: number) {
  const pitch = 1.25 - BERTHS[e.seal].size * 0.25
  switch (e.kind) {
    case 'splash':
      foam.ring(e.x, e.z, 2.6, 0.75, 0.15, 0.7)
      foam.ring(e.x, e.z, 4.5, 0.45, 0.35)
      return playWater(distance, 1)
    case 'surface':
      foam.ring(e.x, e.z, 1.5, 0.5)
      return playWater(distance, 0.3)
    default:
      return playSeal(e.kind, distance, pitch)
  }
}

/** The sea lapping at the rock, and rings round every head that is up in the water */
function lap(colony: Colony, foam: Foam, random: () => number) {
  const a = random() * Math.PI * 2
  let d = REACH
  while (d > 0 && rockAt(SKERRY.x + Math.sin(a) * d, SKERRY.z + Math.cos(a) * d) < 0) d -= 0.15
  foam.ring(SKERRY.x + Math.sin(a) * d, SKERRY.z + Math.cos(a) * d, 0.9 + random() * 0.9, 0.3, 0, 0.5)
  for (const s of colony.seals) if (s.mode === 'bob' && random() < 0.3) foam.ring(s.x, s.z, 1.1, 0.25)
}

/** Harbour seals hauled out on a skerry west of the pier: come too near, or throw a snowball, and they are gone */
export function Seals() {
  const model = useCreature('seal')
  const geometry = useMemo(() => dressSeal(plainGeometry(meshesOf(model.scene)[0])), [model])
  const poses = useMemo(() => BERTHS.map(sealPose), [])
  const skins = useMemo(() => {
    const { map } = meshesOf(model.scene)[0].material as THREE.MeshStandardMaterial
    return BERTHS.map((berth, i) => sealMaterial(map, berth.tint, poses[i]))
  }, [model, poses])
  const rock = useMemo(() => skerryGeometry(), [])
  const stone = useMemo(() => skerryMaterial(), [])
  const foam = useMemo(() => createFoam(CLOCK), [])
  const colony = useMemo(() => new Colony(), [])
  const random = useMemo(() => seededRandom(8), [])
  const target = useMemo<Target>(() => ({ at: HERE, r: 4.2, hit: () => colony.startle() }), [colony])
  const bodies = useRef<(THREE.Mesh | null)[]>([])
  const nextLap = useRef(0)
  useTarget(target)

  useEffect(
    () => () => {
      for (const thing of [geometry, rock, foam.mesh.geometry, stone, foam.mesh.material as THREE.Material, ...skins]) thing.dispose()
    },
    [geometry, rock, foam, stone, skins]
  )

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.5)
    tick(dt)
    colony.step(dt, camera.position)
    const distance = camera.position.distanceTo(HERE)
    for (const e of colony.events.splice(0)) react(e, foam, distance)
    if ((nextLap.current -= dt) < 0) {
      nextLap.current = 0.7
      lap(colony, foam, random)
    }
    colony.seals.forEach((s, i) => {
      const body = bodies.current[i]
      if (!body) return
      body.visible = s.y > -0.85
      body.position.set(s.x, SEA_LEVEL + s.y + rest(s.berth.size, s.roll), s.z)
      body.rotation.set(-s.pitch, s.yaw, s.roll, 'YXZ')
      poses[i].uPose.value.set(s.lift, s.turn, s.tail, s.flip)
      poses[i].uBreath.value = 0.035 * Math.sin(s.breath)
    })
  })

  return (
    <>
      <mesh geometry={rock} material={stone} receiveShadow raycast={() => null} />
      {BERTHS.map((berth, i) => (
        <mesh key={i} ref={(mesh) => void (bodies.current[i] = mesh)} geometry={geometry} material={skins[i]} scale={berth.size} frustumCulled={false} raycast={() => null} />
      ))}
      <primitive object={foam.mesh} />
    </>
  )
}
