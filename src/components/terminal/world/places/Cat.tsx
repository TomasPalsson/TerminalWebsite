'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { clampToWorld, floorAt } from '../colliders'
import { useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { CatBody } from './catBody'
import { CatMind, PURR } from './catMind'
import { catPurrs } from './catSound'
import { SPOTS, inFold, yardStep, type Pt } from './catSpots'

const HIT: [number, number, number] = [0.32, 0.42, 0.5]
const HIT_AT: [number, number, number] = [0, 0.2, 0]
/** A purr is heard about this far off */
const EARSHOT = 7

const [TO, FROM] = [new THREE.Vector3(), new THREE.Vector3()]
const VISITOR: Pt = { x: 0, z: 0 }

/** A step for the cat: by its own rules first, then as far as walls and water allow, and never into the fold */
function step(from: Pt, to: Pt): Pt {
  const wish = yardStep(from, to)
  FROM.set(from.x, 0, from.z)
  TO.set(wish.x, 0, wish.z)
  clampToWorld(TO, FROM)
  return inFold(TO) ? from : { x: TO.x, z: TO.z }
}

/** The farm cat: sits on the hay or under the lantern watching whoever comes, strolls between its places, purrs when stroked */
export function Cat() {
  const model = useCreature('cat')
  const mind = useMemo(() => new CatMind(SPOTS), [])
  const body = useMemo(() => new CatBody(model), [model])
  const handle = useRef<THREE.Group>(null)
  const touch = useMemo<Touch>(() => ({ label: 'Cat · stroke', act: () => mind.stroke() }), [mind])
  useEffect(() => () => body.dispose(), [body])

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.1)
    VISITOR.x = camera.position.x
    VISITOR.z = camera.position.z
    mind.update(dt, VISITOR, step)
    // Posed with the seconds it is owed when it is looked at, every few frames from far off; out of sight only moved
    const due = body.watch.take(viewFrom(camera), dt)
    if (due > 0) body.pose(mind, due, clock.elapsedTime, floorAt)
    else if (!body.watch.seen) body.move(mind, floorAt)
    handle.current?.position.copy(body.root.position)
    handle.current?.rotation.set(0, mind.heading, 0)
    if (mind.events.length === 0) return
    const near = 1 - Math.hypot(VISITOR.x - mind.x, VISITOR.z - mind.z) / EARSHOT
    for (const event of mind.said()) if (event === 'purr') catPurrs(near, PURR)
  })

  return (
    <>
      <primitive object={body.root} />
      <group ref={handle}>
        <Touchable touch={touch} at={HIT_AT} size={HIT} />
      </group>
    </>
  )
}
