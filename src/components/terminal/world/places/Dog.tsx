'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { clampToWorld, floorAt } from '../colliders'
import { useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { DogBody } from './dogBody'
import { DogMind, type Pt, type Trick } from './dogMind'
import { dogSays } from './dogSound'
import { FX, FZ } from './farmLayout'

/** On the trodden snow before the middle farmhouse door, looking out over the fold */
const DOORSTEP = { x: FX + 3.1, z: FZ - 1.2, heading: -Math.PI / 2 }
const ASK: Record<Trick, string> = { paw: 'ask for a paw', rollover: 'ask it to roll over', playDead: 'say "bang!"' }
const HIT: [number, number, number] = [0.5, 0.75, 0.9]
const HIT_AT: [number, number, number] = [0, 0.36, 0.05]
/** Barks carry about this far */
const EARSHOT = 45

const [TO, FROM] = [new THREE.Vector3(), new THREE.Vector3()]
const VISITOR: Pt = { x: 0, z: 0 }

/** A step for the dog: as far as land and walls allow, the way the walker is held back */
function step(from: Pt, to: Pt): Pt {
  FROM.set(from.x, 0, from.z)
  TO.set(to.x, 0, to.z)
  clampToWorld(TO, FROM)
  return { x: TO.x, z: TO.z }
}

/** Sámur, the farm's Icelandic sheepdog: meets whoever comes, follows them about, and knows three tricks */
/** What touching the dog does: the next trick, and the label moves on to the one after */
function touchFor(mind: DogMind): Touch {
  const touch: Touch = {
    label: `Sámur · ${ASK[mind.offer]}`,
    act: () => {
      mind.pet()
      touch.label = `Sámur · ${ASK[mind.offer]}`
    },
  }
  return touch
}

export function Dog() {
  const model = useCreature('dog')
  const mind = useMemo(() => new DogMind(DOORSTEP), [])
  const body = useMemo(() => new DogBody(model), [model])
  const handle = useRef<THREE.Group>(null)
  const touch = useMemo(() => touchFor(mind), [mind])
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
    for (const event of mind.said()) dogSays(event, near)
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
