'use client'

import React, { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { meshesOf, plainGeometry, snowLit, useCreature } from '../creatures/models'
import { viewFrom, Watch } from '../creatures/sight'
import { thinned } from '../creatures/thrift'
import { useTarget, type Target } from '../targets'
import { BEDS, ROOST, iceLevel } from './swansLayout'
import { Flock } from './swansMind'
import { poseSwan } from './swansPose'
import { skinSwan, swanBody } from './swansRig'
import { whoop } from './swansSound'

/** Where a snowball has to land to hit them: the middle of wherever they are now */
const AIM = new THREE.Vector3(ROOST.x, 0, ROOST.z)

/** How much of the sky's light the feathers give back: white birds on ice at night are the brightest thing there */
const GLOW = 0.32

/** One coat per colour of swan, from the model's own */
function coats(from: THREE.Material): THREE.MeshStandardMaterial[] {
  const made = new Map<string, THREE.MeshStandardMaterial>()
  return BEDS.map(({ tint }) => {
    const known = made.get(tint)
    if (known) return known
    const coat = snowLit(from, GLOW)
    coat.color.set(tint)
    coat.roughness = 0.9
    coat.metalness = 0
    made.set(tint, coat)
    return coat
  })
}

/**
 * Álftir: a pair of whooper swans and their grey young of last summer, asleep on the lake's ice with their bills
 * under their wings. The lightest sleeper lifts its head when somebody is still far off; come nearer and they all
 * look, nearer still and they get to their feet and call, and from closer than that they walk off over the ice,
 * looking back. Left alone they come back and lie down. A snowball sends them off at once.
 */
export function Swans() {
  const model = useCreature('swan')
  const shape = useMemo(() => skinSwan(plainGeometry(meshesOf(model.scene)[0])), [model])
  const skins = useMemo(() => coats(meshesOf(model.scene)[0].material as THREE.Material), [model])
  const flock = useMemo(() => new Flock(), [])
  const bodies = useMemo(() => {
    const level = iceLevel()
    return BEDS.map((bed, i) => {
      const body = swanBody(shape, skins[i])
      body.root.scale.setScalar(bed.size)
      body.root.position.set(bed.x, level, bed.z)
      body.root.rotation.y = bed.yaw
      poseSwan(body.frame, flock.swans[i].pose)
      return { ...body, watch: new Watch(body.root) }
    })
  }, [shape, skins, flock])
  // A phone keeps the pair
  const shown = useSceneStore((s) => thinned(BEDS.length, s.quality))
  const target = useMemo<Target>(() => ({ at: AIM, r: 2.6, hit: () => flock.startle() }), [flock])
  useTarget(target)
  useEffect(
    () => () => {
      shape.dispose()
      for (const skin of new Set(skins)) skin.dispose()
      for (const body of bodies) body.mesh.skeleton.dispose()
    },
    [shape, skins, bodies]
  )

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.25)
    flock.step(dt, camera.position, shown)
    for (const e of flock.events.splice(0)) whoop(Math.hypot(e.x - camera.position.x, e.z - camera.position.z), 1.06 - e.swan * 0.05)
    const view = viewFrom(camera)
    let [x, z] = [0, 0]
    bodies.forEach((body, i) => {
      const swan = flock.swans[i]
      body.root.visible = i < shown
      if (i >= shown) return
      x += swan.x / shown
      z += swan.z / shown
      // The root goes where the mind has it every frame; the bones only when somebody can see them
      body.root.position.x = swan.x
      body.root.position.z = swan.z
      body.root.rotation.y = swan.yaw
      if (body.watch.take(view, dt) > 0) poseSwan(body.frame, swan.pose)
    })
    AIM.set(x, bodies[0].root.position.y + 0.4, z)
  })

  return (
    <>
      {bodies.map((body, i) => (
        <primitive key={i} object={body.root} />
      ))}
    </>
  )
}
