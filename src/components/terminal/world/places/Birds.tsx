'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { seededRandom } from '../../random'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { show, thinnable } from '../creatures/fade'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { SEA_LEVEL } from '../terrain'
import type { Lane } from './birdsFlight'
import { Fold, GULL_WING } from './birdsFold'
import { Gull, gullClips } from './birdsGull'
import { birdMaterial, type Neck } from './birdsLook'
import { gullStands, ravenRoosts } from './birdsPerches'
import { Raven, ravenClips } from './birdsRaven'
import { PX } from './pierLayout'

/** Round and round over the fjord off the pier's end: two rings and an eight, at different heights and paces */
const LANES: Lane[] = [
  { x: PX + 4, z: -80, rx: 26, rz: 20, y: SEA_LEVEL + 17, swell: 2.5, period: 34, eight: false, phase: 0 },
  { x: PX - 14, z: -72, rx: 30, rz: 13, y: SEA_LEVEL + 22, swell: 3, period: 46, eight: true, phase: 2.1 },
  { x: PX + 15, z: -67, rx: 20, rz: 16, y: SEA_LEVEL + 13, swell: 2, period: 29, eight: false, phase: 4 },
]
/** The gull that comes down to the pier is the one whose ring passes nearest it */
const VISITOR = 2
/** Roosts the two ravens start on: a gable and the snow by the gate */
const HOME = [1, 3]
/** Where the standing gull's neck is, in its own metres */
const GULL_NECK: Neck = { y: 0.31, soft: 0.035, x: 0, z: 0.06 }
const ON_GABLE: [number, number, number] = [0.6, 0.7, 0.6]
const ON_SNOW: [number, number, number] = [1.7, 0.8, 1.7]

type Model = { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

/** Gives every mesh under a bird its material, and has the ones that stand on the ground throw a shadow */
function dress(root: THREE.Object3D, material: THREE.Material, shadow: boolean) {
  for (const mesh of meshesOf(root)) {
    mesh.material = material
    mesh.castShadow = shadow
  }
}

function makeRavens(model: Model, events: (i: number) => { aloft: (up: boolean) => void; landed: (roost: number) => void }) {
  const roosts = ravenRoosts()
  const { material } = birdMaterial(meshesOf(model.scene)[0].material as THREE.Material, { rim: 0.5, lift: 0.03 })
  const clips = ravenClips(model.animations[0])
  const birds = HOME.map((at, i) => new Raven(model, clips, roosts, at, seededRandom(31 + i * 7), events(i), 1 - i * 0.12))
  for (const bird of birds) dress(bird.root, material, true)
  return { roosts, birds, material }
}

function makeGulls(model: Model, standing: Model) {
  const from = meshesOf(standing.scene)[0]
  const { material: plumage, head } = birdMaterial(from.material as THREE.Material, { neck: GULL_NECK, rim: 0.5, lift: 0.1 })
  const still = new THREE.Mesh(plainGeometry(from), thinnable(plumage))
  const look = { rim: 0.45, lift: 0.14 }
  const drawn = meshesOf(model.scene)[0].material as THREE.Material
  // The one that comes down has feathers of its own: it thins out as it becomes the standing bird, the others do not
  const [material, visitor] = [birdMaterial(drawn, look).material, thinnable(birdMaterial(drawn, look).material)]
  const clips = gullClips(model.animations[0])
  const blend = (standingShare: number, flyingShare: number, fold: number) => {
    show(still, [plumage], standingShare)
    show(birds[VISITOR].actor.root, [visitor], flyingShare)
    wings.apply(fold)
  }
  const birds: Gull[] = LANES.map((lane, i) => new Gull(model, clips, lane, i + 1, seededRandom(53 + i * 11), i === VISITOR ? { stands: gullStands(), still, head, blend } : undefined))
  const wings = new Fold(birds[VISITOR].actor.root, GULL_WING)
  birds.forEach((bird, i) => dress(bird.actor.root, i === VISITOR ? visitor : material, false))
  // Until it first comes down there is only the bird that flies
  blend(0, 1, 0)
  return { birds, still, materials: [material, visitor, plumage] }
}

/** The birds of the winter night: a pair of ravens about the farm, and gulls over the fjord off the pier */
export function Birds() {
  const [ravenModel, gullModel, standingModel] = [useCreature('raven'), useCreature('gull'), useCreature('gullStanding')]
  const camera = useThree((state) => state.camera)
  const [on, setOn] = useState(HOME)
  const [aloft, setAloft] = useState([false, false])
  const ravens = useMemo(() => {
    const change = <T,>(i: number, value: T) => (was: T[]) => was.map((v, k) => (k === i ? value : v))
    return makeRavens(ravenModel, (i) => ({ aloft: (up) => setAloft(change(i, up)), landed: (roost) => setOn(change(i, roost)) }))
  }, [ravenModel])
  const gulls = useMemo(() => makeGulls(gullModel, standingModel), [gullModel, standingModel])
  const touches = useMemo(() => ravens.birds.map((bird): Touch => ({ label: 'Raven · say hello', act: () => bird.greet(camera.position) })), [ravens, camera])

  useEffect(
    () => () => {
      for (const bird of [...ravens.birds, ...gulls.birds]) bird.dispose()
      for (const material of [ravens.material, ...gulls.materials]) material.dispose()
      gulls.still.geometry.dispose()
    },
    [ravens, gulls]
  )

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const [time, eye, view] = [state.clock.elapsedTime, state.camera.position, viewFrom(state.camera)]
    ravens.birds.forEach((bird, i) => {
      const mate = ravens.birds[1 - i]
      // When one goes up the other, if it is close by, goes after it
      if (bird.frame(dt, time, eye, mate.bound, view) && mate.root.position.distanceTo(bird.root.position) < 16) mate.startle(0.5 + (time % 0.7))
    })
    for (const bird of gulls.birds) bird.frame(dt, time, eye, view)
  })

  return (
    <>
      {ravens.birds.map((bird, i) => {
        const roost = ravens.roosts[on[i]]
        return (
          <React.Fragment key={i}>
            <primitive object={bird.root} />
            {!aloft[i] && <Touchable touch={touches[i]} at={[roost.x, roost.y + 0.25, roost.z]} size={roost.room > 0 ? ON_SNOW : ON_GABLE} />}
          </React.Fragment>
        )
      })}
      {gulls.birds.map((bird, i) => (
        <primitive key={i} object={bird.actor.root} />
      ))}
      <primitive object={gulls.still} />
    </>
  )
}
