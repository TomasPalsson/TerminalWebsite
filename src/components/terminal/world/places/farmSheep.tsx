'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSceneStore } from '../../sceneStore'
import { useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { thinned } from '../creatures/thrift'
import { worldUniforms } from '../worldUniforms'
import { FarmBreath } from './farmBreath'
import { FX, FZ, ground } from './farmLayout'
import { SheepRig } from './farmSheepRig'
import { baa } from './farmSound'
import type { Flock } from './farmWander'

const NAMES = ['Embla', 'Snælda', 'Lambið', 'Askja', 'Gráni', 'Mósa', 'Brandur', 'Svarta']
/** Each one's own voice: the lamb squeaks, the old black ewe is deep */
const PITCH = [1.0, 1.12, 1.6, 0.9, 1.05, 0.85, 0.78, 0.7]
const HIT: [number, number, number] = [0.62, 0.8, 1.15]
const HIT_AT: [number, number, number] = [0, 0.42, 0.05]
/** Visitors this close to the farm are noticed by the flock */
const NEAR_FOLD = 40
/** Past this the flock is out of mind: nothing of it can be seen, so it waits */
const ASLEEP = 110
const VISITOR = { x: 0, z: 0 }

/** A hit box that rides on one sheep */
function SheepTouch({ flock, i }: { flock: Flock; i: number }) {
  const group = useRef<THREE.Group>(null)
  const touch = useMemo<Touch>(
    () => ({
      label: `${NAMES[i]} · pet the sheep`,
      act: () => {
        flock.pet(i)
        baa(PITCH[i])
      },
    }),
    [flock, i]
  )
  useFrame(() => {
    const s = flock.sheep[i]
    group.current?.position.set(FX + s.x, ground(s.x, s.z), FZ + s.z)
    group.current?.rotation.set(0, s.yaw, 0)
  })
  return (
    <group ref={group}>
      <Touchable touch={touch} at={HIT_AT} size={HIT} />
    </group>
  )
}

/** Eight Icelandic sheep in the fold: they wander, look at you, chew, and answer a pat */
export function FarmSheep({ flock }: { flock: Flock }) {
  const model = useCreature('sheep')
  const rig = useMemo(() => new SheepRig(model.scene), [model])
  useEffect(() => () => rig.dispose(), [rig])
  // A phone keeps fewer of them: the first few, the lamb among them
  const shown = useSceneStore((s) => thinned(flock.sheep.length, s.quality))
  useFrame(({ camera }, delta) => {
    const away = Math.hypot(camera.position.x - FX, camera.position.z - FZ)
    // Asleep, but not before every sheep has once been stood in the fold
    if (away > ASLEEP && rig.posed) return
    const dt = Math.min(delta, 0.1)
    VISITOR.x = camera.position.x - FX
    VISITOR.z = camera.position.z - FZ
    flock.update(dt, away < NEAR_FOLD ? VISITOR : null)
    // Each sheep is posed when it is looked at, and less often from far off; the others are only moved
    rig.update(flock, worldUniforms.uTime.value, dt, viewFrom(camera), shown)
  })
  return (
    <>
      <primitive object={rig.group} />
      <FarmBreath rig={rig} flock={flock} shown={shown} />
      {flock.sheep.slice(0, shown).map((_, i) => (
        <SheepTouch key={i} flock={flock} i={i} />
      ))}
    </>
  )
}
