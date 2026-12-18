'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import { useSolids } from '../colliders'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { thinned } from '../creatures/thrift'
import { useScans } from '../scans'
import { shadowNear } from '../shade'
import { useTarget, type Target } from '../targets'
import { SEA_LEVEL } from '../terrain'
import { cliffGeometry } from './puffinsCliff'
import { Colony, type ColonyEvent } from './puffinsColony'
import { PuffinFlock } from './puffinsFlock'
import { BLUFF, SOLIDS, STACK } from './puffinsLayout'
import { rounded } from './puffinsLook'
import { growl, whirr } from './puffinsSound'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

const COUNT = 9
/** Where the sea leaves its mark on the columns: dark weed, a hand or two above the water */
const TIDE = { y: SEA_LEVEL, reach: 0.6, tint: [0.035, 0.032, 0.014] as [number, number, number], rough: 0.3 }
/** The landward face of the bluff, where the birds within reach are: what a hand or a snowball is aimed at */
const FACE: [number, number, number] = [BLUFF.x, SEA_LEVEL + 1.5, BLUFF.z + 2]
const FACE_SIZE: [number, number, number] = [5.6, 2.6, 1.6]
/** Bluff and stack and the air the birds fly through all fit in a ball this big about this point */
const MIDDLE = new THREE.Vector3((BLUFF.x + STACK.x) / 2, SEA_LEVEL + 2, (BLUFF.z + STACK.z) / 2)
const FAR = 75

/** Turns what the colony just did into sound */
function react(e: ColonyEvent, eye: THREE.Vector3) {
  const distance = Math.hypot(e.x - eye.x, e.z - eye.z)
  if (e.kind === 'whirr') whirr(distance)
  if (e.kind === 'growl') growl(distance, 0.94 + (e.bird % 3) * 0.06)
}

/** The basalt itself: columns, burrows and fallen rock, drawn at once and solid to walk into */
function Cliff() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const shape = useMemo(() => cliffGeometry(unitShapes(rocks)), [rocks])
  const look = useMemo(() => stoneLook({ scans, rocks: rockPictures(rocks), line: TIDE, key: 'puffins' }), [scans, rocks])
  useEffect(
    () => () => {
      shape.dispose()
      look.dispose()
    },
    [shape, look]
  )
  useSolids(SOLIDS)
  return <mesh geometry={shape} material={look} castShadow receiveShadow raycast={() => null} />
}

/**
 * Lundar: a small colony of puffins on a bluff of basalt columns on the east shore, with a stack off it that the
 * sea has cut loose. They stand at their burrows, look about, stretch and rattle bills; now and then one whirrs
 * off for a round low over the water. Reach for one and it waddles into its burrow and looks out at you.
 * (Puffins winter far out at sea. But this world has elves.)
 */
export function Puffins() {
  const model = useCreature('puffin')
  const colony = useMemo(() => new Colony(), [])
  const flock = useMemo(() => {
    const from = meshesOf(model.scene)[0]
    return new PuffinFlock(rounded(plainGeometry(from)), (from.material as THREE.MeshStandardMaterial).map, COUNT)
  }, [model])
  // A phone keeps a smaller colony
  const shown = useSceneStore((s) => thinned(COUNT, s.quality))
  const eye = useRef(new THREE.Vector3())
  const wait = useRef(0)
  const target = useMemo<Target>(() => ({ at: new THREE.Vector3(...FACE), r: 2.6, hit: () => colony.scare() }), [colony])
  const touch = useMemo(() => ({ label: 'Puffin · reach out to it', act: () => colony.shoo(colony.nearest(eye.current.x, eye.current.z, flock.bodies.mesh.count)) }), [colony, flock])
  useTarget(target)
  useEffect(() => () => flock.dispose(), [flock])

  useFrame(({ camera }, delta) => {
    eye.current.copy(camera.position)
    const far = camera.position.distanceTo(MIDDLE)
    flock.shade(shadowNear(camera.position, BLUFF.x, BLUFF.z, 6))
    wait.current += Math.min(delta, 0.5)
    // From far off nobody can tell how often they are moved, and from further still they are not moved at all
    if (far > FAR || (far > 45 && wait.current < 0.1)) return
    colony.step(wait.current, shown)
    wait.current = 0
    for (const e of colony.events.splice(0)) react(e, camera.position)
    flock.show(colony.birds, shown)
  })

  return (
    <>
      <Cliff />
      <primitive object={flock.bodies.mesh} />
      <primitive object={flock.wings.mesh} />
      <Touchable touch={touch} at={FACE} size={FACE_SIZE} />
    </>
  )
}
