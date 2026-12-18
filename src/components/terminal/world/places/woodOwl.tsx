'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { Actor } from '../creatures/actor'
import { show, thinnable } from '../creatures/fade'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { birdMaterial, type Neck } from './birdsLook'
import type { Perch } from './woodLayout'
import type { Crown } from './woodOwlWay'
import { flyingCoat } from './woodOwlCoat'
import { OwlRig } from './woodOwlRig'

/** The flying model's material for its eyes, by the name it came with */
const EYES = 'Eyes'
/** The bones its wings hang from at the shoulder, and how small a folded wing is drawn in to: it has no joints to fold by */
const WING = /^Bone007[LR]/
const FOLDED = 0.3
const HIT_SIZE: [number, number, number] = [0.5, 0.7, 0.5]
/** Where the scanned owl's head sits on its shoulders, in its own metres: toes at 0 */
const NECK: Neck = { y: 0.27, soft: 0.04, x: 0.01, z: 0.06 }
/** A snowy owl is the palest thing in the wood: the sky's light shows on it */
const PALE = { rim: 0.3, lift: 0.14 }

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** The two birds the owl is made of: the museum's scan to sit, the one with bones to fly */
function makeBodies(sitting: Model, onTheWing: Model) {
  const from = meshesOf(sitting.scene)[0]
  const { material, head } = birdMaterial(from.material as THREE.Material, { neck: NECK, ...PALE })
  const still = new THREE.Mesh(plainGeometry(from), thinnable(material))
  still.castShadow = true
  const flying = new Actor(onTheWing)
  const feathers = meshesOf(flying.root).map((mesh) => {
    // Its feathers are recoloured to the scan's; its eyes are left as they were drawn
    const drawn = mesh.material as THREE.Material
    mesh.material = thinnable(drawn.name === EYES ? birdMaterial(drawn, PALE).material : flyingCoat(drawn, PALE))
    return mesh.material
  })
  const wings: THREE.Object3D[] = []
  flying.root.traverse((o) => void (WING.test(o.name) && wings.push(o)))
  const blend = (sitting: number, aloft: number, fold: number) => {
    show(still, [material], sitting)
    show(flying.root, feathers, aloft)
    for (const wing of wings) wing.scale.setScalar(1 - (1 - FOLDED) * fold)
  }
  return { bodies: { still, head, flying, beat: onTheWing.animations[0].name, blend }, materials: [material, ...feathers] }
}

/** The snowy owl on a dead tree's limb: watches you, hoots when touched, and goes to another tree */
export function Owl({ perches, start, crowns }: { perches: Perch[]; start: number; crowns: Crown[] }) {
  const [sitting, onTheWing] = [useCreature('owl'), useCreature('owlFlying')]
  const [at, setAt] = useState(start)
  const [aloft, setAloft] = useState(false)
  const owl = useMemo(() => {
    const made = makeBodies(sitting, onTheWing)
    return { ...made, rig: new OwlRig(perches, start, { aloft: setAloft, landed: setAt }, made.bodies, crowns) }
  }, [sitting, onTheWing, perches, start, crowns])
  const touch = useMemo<Touch>(() => ({ label: 'Owl · say hello', act: () => owl.rig.greet() }), [owl])
  useEffect(
    () => () => {
      owl.bodies.flying.dispose()
      owl.bodies.still.geometry.dispose()
      for (const material of owl.materials) material.dispose()
    },
    [owl]
  )
  useFrame((state, dt) => owl.rig.frame(state.camera.position, Math.min(dt, 0.05), state.clock.elapsedTime))
  const perch = perches[at]
  return (
    <>
      <primitive object={owl.rig.root} />
      {!aloft && <Touchable touch={touch} at={[perch.x, perch.y + 0.25, perch.z]} size={HIT_SIZE} />}
    </>
  )
}
