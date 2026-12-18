'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { SEA_LEVEL } from '../terrain'
import { callWhale, drain, paddle, seesWater, session, startSession } from './whaleDirector'
import { dressEiders, eiderMaterial } from './whaleDuckLook'
import { createFoam } from './whaleFoam'
import { swim, whaleMaterial } from './whaleMaterial'
import { dressWhale } from './whaleShape'
import { createSpray, fxClock, fxScale } from './whaleSpray'

export { callWhale }

const EIDERS = 6
const SPOT = new THREE.Object3D()
SPOT.rotation.order = 'YXZ'

/** Sets the six eiders' places: bobbing, tipping over to dive, the back of one tilting up as it goes under */
function seat(mesh: THREE.InstancedMesh, time: number) {
  session.ducks.forEach((d, i) => {
    const diving = d.state === 'dive' ? Math.min(1, d.t / 0.5) : d.state === 'under' ? 1 : d.state === 'rise' ? 0.4 * (1 - Math.min(1, d.t / 0.6)) : 0
    const bob = Math.sin(time * 1.7 + i * 2.1) * 0.035 + Math.sin(time * 0.9 + i) * 0.02
    SPOT.position.set(d.x, SEA_LEVEL + bob - d.depth * 0.65, d.z)
    SPOT.rotation.set(0.05 * Math.sin(time * 1.3 + i) + diving * 1.0, d.yaw, 0.06 * Math.sin(time * 1.1 + i * 3))
    SPOT.updateMatrix()
    mesh.setMatrixAt(i, SPOT.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
}

/** The humpback in the fjord, the moment people will tell others about, and the eiders by the beach */
export function Whale() {
  const model = useCreature('whale')
  const geometry = useMemo(() => dressWhale(plainGeometry(meshesOf(model.scene)[0])), [model])
  const material = useMemo(() => whaleMaterial(meshesOf(model.scene)[0].material as THREE.MeshStandardMaterial), [model])
  const duck = useCreature('eider')
  const ducks = useMemo(() => plainGeometry(meshesOf(duck.scene)[0]), [duck])
  const duckSkin = useMemo(() => eiderMaterial(meshesOf(duck.scene)[0].material as THREE.MeshStandardMaterial), [duck])
  const spray = useMemo(() => createSpray(seededRandom(77)), [])
  const foam = useMemo(() => createFoam(), [])
  const body = useRef<THREE.Group>(null)
  const eiders = useRef<THREE.InstancedMesh>(null)
  const wash = useRef(0)

  useEffect(() => {
    startSession(Math.floor(Math.random() * 1e6))
    if (body.current) body.current.rotation.order = 'YXZ'
    return () => {
      session.ducks = []
    }
  }, [])

  useEffect(() => {
    if (eiders.current) dressEiders(eiders.current)
  }, [ducks, duckSkin])

  useEffect(
    () => () => {
      for (const thing of [geometry, ducks, spray.points.geometry, foam.mesh.geometry]) thing.dispose()
      for (const thing of [material, duckSkin, spray.points.material as THREE.Material, foam.mesh.material as THREE.Material]) thing.dispose()
    },
    [geometry, material, ducks, duckSkin, spray, foam]
  )

  useFrame(({ camera, size }, delta) => {
    // The world's clock can jump (loading, a stalled tab); the whale's own never does
    const dt = Math.min(delta, 1)
    fxClock.value += dt
    if ('fov' in camera) fxScale.value = size.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov as number) / 2))
    const { whale } = session
    const p = whale.pose
    whale.step(dt, seesWater(camera, p.x, p.z, dt))
    drain(whale, spray, foam, camera.position)
    paddle(dt, camera.position, spray, foam)
    swim.uPhase.value += dt * (1.6 + p.bend * 1.8)
    swim.uBend.value = p.bend
    swim.uFlip.value = p.flip
    swim.uArch.value = p.arch
    const group = body.current
    if (group) {
      group.visible = whale.topY > -0.4
      group.position.set(p.x, SEA_LEVEL + p.y, p.z)
      group.rotation.set(-p.pitch, p.yaw, p.roll)
    }
    if (eiders.current) seat(eiders.current, fxClock.value)
    wash.current = washing(wash.current - dt, whale.topY, foam, p.x, p.z)
  })

  return (
    <>
      <group ref={body}>
        <mesh geometry={geometry} material={material} frustumCulled={false} />
      </group>
      <instancedMesh ref={eiders} args={[ducks, duckSkin, EIDERS]} frustumCulled={false} />
      <primitive object={spray.points} />
      <primitive object={foam.mesh} />
    </>
  )
}

/** A slick of ripples round the back while it lies at the surface */
function washing(left: number, top: number, foam: ReturnType<typeof createFoam>, x: number, z: number): number {
  if (left > 0 || top < -0.9 || top > 1.5) return left
  foam.ring(x, z, 5, 0.16)
  return 1.6
}
