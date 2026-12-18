'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { useTarget, type Target } from '../targets'
import { SEA_LEVEL } from '../terrain'
import { birdMaterial, type Head } from './birdsLook'
import { Eagle as Mind } from './eagleMind'
import { PERCH, ROCK, TOP, rockGeometry } from './eagleRock'
import { yelps } from './eagleSound'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

/** Where its neck is, in the baked model's own metres: above this the scan is turned as its head (lower, the wrists of its wings stand as high as its neck) */
const NECK = { x: -0.11, y: 0.915, z: 0.03, soft: 0.035 }
/** The branch it grips is this high up the model: that much of it (wing tips, tail) hangs down beside the knob it sits on */
const GRIP = 0.33
/** Where it sits: on the knob at the landward lip of the rock, breast to the beach, a little askew */
const SEAT = new THREE.Vector3(ROCK.x + PERCH.x, SEA_LEVEL + TOP - GRIP, ROCK.z + PERCH.z)
/** Dark wrack where the sea washes the rock, a hand or two above the water */
const TIDE = { y: SEA_LEVEL, reach: 0.6, tint: [0.035, 0.032, 0.014] as [number, number, number], rough: 0.3 }
const FACING = 0.3
const AIM = new THREE.Vector3(SEAT.x, SEAT.y + 0.7, SEAT.z)
/** From further than this nobody can tell whether its head moves */
const FAR = 110

/** Puts the bird as its mind has it: the head by the shader, the duck by tipping all of it forward */
function show(mind: Mind, head: Head, bird: THREE.Mesh) {
  head.uYaw.value = mind.turn
  head.uNod.value = mind.nod
  bird.rotation.x = mind.duck * 0.35
  bird.position.y = SEAT.y - mind.duck * 0.05
}

/**
 * Haförn: a white-tailed eagle on a stack in the fjord, west of the seals. It sits out the night there with its
 * wings half open, snapping its head round to whatever moves; it watches whoever comes along the beach and cries
 * when they come close. Nobody can reach it, and a snowball only makes it duck and cry.
 */
export function Eagle() {
  const model = useCreature('eagle')
  const shape = useMemo(() => plainGeometry(meshesOf(model.scene)[0]), [model])
  const coat = useMemo(() => birdMaterial(meshesOf(model.scene)[0].material as THREE.Material, { neck: NECK, rim: 0.7, lift: 0.07 }), [model])
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const rock = useMemo(() => ({ shape: rockGeometry(unitShapes(rocks)), stone: stoneLook({ scans, rocks: rockPictures(rocks), line: TIDE, key: 'eagle' }) }), [scans, rocks])
  const mind = useMemo(() => new Mind(seededRandom(23)), [])
  const target = useMemo<Target>(() => ({ at: AIM, r: 1.1, hit: () => mind.startle() }), [mind])
  const bird = useRef<THREE.Mesh>(null)
  useTarget(target)
  useEffect(
    () => () => {
      for (const thing of [shape, coat.material, rock.shape, rock.stone]) thing.dispose()
    },
    [shape, coat, rock]
  )

  useFrame(({ camera }, delta) => {
    const [dx, dz] = [camera.position.x - SEAT.x, camera.position.z - SEAT.z]
    const far = Math.hypot(dx, dz)
    if (far > FAR || !bird.current) return
    if (mind.step(Math.min(delta, 0.25), Math.atan2(dx, dz) - FACING, far)) yelps(far)
    show(mind, coat.head, bird.current)
  })

  return (
    <>
      <mesh geometry={rock.shape} material={rock.stone} receiveShadow raycast={() => null} />
      <mesh ref={bird} geometry={shape} material={coat.material} position={SEAT} rotation-y={FACING} rotation-order="YXZ" raycast={() => null} />
    </>
  )
}
