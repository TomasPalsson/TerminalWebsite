'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { clampToWorld } from '../colliders'
import { Watch, viewFrom } from '../creatures/sight'
import { sceneStore } from '../../sceneStore'
import { noteDone } from '../huntNotesLive'
import { groundAt } from '../terrain'
import { SNOW } from './cabinProps'
import { DOORWAY } from './churchBuild'
import { FACING, FLOOR, NAVE, SITE } from './churchLayout'
import { ladPieces, skinned, standUp, woolLook } from './yuleFigure'
import { floorOf, type LadPlan, type Pt } from './yuleLads'
import { LadMind, TrailMind, type Walker } from './yuleMind'
import { apply, atEase, doorAjar, poseFor, type Stance } from './yulePose'
import { churchLeaf, drift, heldBy, standingBy } from './yuleProps'
import { slam } from './yuleSound'
import { yuleTier } from './yuleTier'

/** Further off than this nobody could tell what he is doing: he is left as he stands, and nothing of him is worked out */
const NOTICED = 90
/** The door leaf stands this far out from the church's own (which stays shut behind it, in the dark) */
const LEAF_OUT = 0.085
/** His feet sink this far into the snow */
const SUNK = 0.02

const [TO, FROM, GAZE] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const WALKER: Walker = { x: 0, z: 0, watching: 0 }

/** A step for the one who follows: as far as walls and water allow */
function step(from: Pt, to: Pt): Pt {
  FROM.set(from.x, 0, from.z)
  TO.set(to.x, 0, to.z)
  clampToWorld(TO, FROM)
  return { x: TO.x, z: TO.z }
}

/** Everything that is made once for a lad: himself on his bones, his mind, and what stands about him */
function build(plan: LadPlan) {
  const look = woolLook()
  const shape = skinned([...ladPieces(plan.build, yuleTier(sceneStore.getState().quality).coarse), ...heldBy(plan.name)], plan.name.length)
  const rig = standUp(shape, look, plan.size)
  const floor = floorOf(plan)
  rig.root.position.set(plan.spot.x, floor(plan.spot.x, plan.spot.z), plan.spot.z)
  rig.root.rotation.y = plan.facing
  const standing = standingBy(plan.name)
  const things = standing.length ? mergeParts(standing) : null
  const mound = plan.cover.kind === 'round' && plan.cover.mound ? mergeParts([drift(plan.name.length)]) : null
  const snow = new THREE.MeshStandardMaterial({ color: SNOW, roughness: 0.85 })
  const mind = plan.trails ? new TrailMind(plan) : new LadMind(plan)
  const stance: Stance = { motion: plan.motion, work: 0, speed: 0, stride: 0, crouch: 0, peek: 0, gaze: 0 }
  return { look, shape, rig, floor, things, mound, snow, mind, stance, watch: new Watch(rig.root), now: atEase(), goal: atEase() }
}

/** The church door as Hurðaskellir has it: a leaf that swings out over the dark doorway, there only while it is ajar */
function SlammedDoor({ ajar }: { ajar: React.RefObject<number> }) {
  const built = useMemo(() => {
    const { leaf, dark } = churchLeaf()
    return { leaf: mergeParts(leaf), dark: mergeParts([dark]), look: woolLook(0.2), black: new THREE.MeshBasicMaterial({ color: '#020202' }) }
  }, [])
  const [swing, whole] = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)]
  useEffect(() => () => [built.leaf, built.dark, built.look, built.black].forEach((thing) => thing.dispose()), [built])
  useFrame(() => {
    if (whole.current) whole.current.visible = ajar.current > 0.002
    if (swing.current) swing.current.rotation.y = -ajar.current
  })
  return (
    <group position={[SITE.x, FLOOR, SITE.z]} rotation={[0, FACING, 0]}>
      <group ref={whole} position={[-DOORWAY.w / 2, 0, NAVE.l / 2 + LEAF_OUT]} visible={false}>
        <mesh geometry={built.dark} material={built.black} position={[0, 0, -0.012]} raycast={() => null} />
        <group ref={swing}>
          <mesh geometry={built.leaf} material={built.look} castShadow raycast={() => null} />
        </group>
      </group>
    </group>
  )
}

/** One Yule lad at his mischief: shy, quick, and never where he was when somebody comes to look */
export function YuleLad({ plan }: { plan: LadPlan }) {
  const built = useMemo(() => build(plan), [plan])
  const ajar = useRef(0)
  useEffect(() => () => [built.shape, built.look, built.snow, built.things, built.mound].forEach((thing) => thing?.dispose()), [built])

  useFrame(({ camera }, delta) => {
    const { mind, rig, floor, watch } = built
    const dt = Math.min(delta, 0.1)
    WALKER.x = camera.position.x
    WALKER.z = camera.position.z
    const away = Math.hypot(WALKER.x - mind.x, WALKER.z - mind.z)
    if (away > NOTICED && mind.state === 'busy') return
    TO.set(mind.x, rig.root.position.y + 0.7 * plan.size, mind.z).sub(camera.position).normalize()
    WALKER.watching = TO.dot(camera.getWorldDirection(GAZE))
    if (mind instanceof TrailMind) mind.update(dt, WALKER, step)
    else mind.update(dt, WALKER)
    // Caught at it: he froze under a stare
    if (mind.state === 'frozen') noteDone('yule')
    rig.root.position.set(mind.x, floor(mind.x, mind.z) - SUNK - (plan.sink ?? 0) * mind.crouch, mind.z)
    rig.root.rotation.set(0, mind.heading, 0)
    const due = watch.take(viewFrom(camera), dt)
    if (due > 0) apply(rig, built.now, poseFor(Object.assign(built.stance, { work: mind.work, speed: mind.speed, stride: mind.stride, crouch: mind.crouch, peek: mind.peek, gaze: mind.gaze }), built.goal), due)
    if (plan.motion !== 'slam') return
    const was = ajar.current
    // Left alone the door is his to play with; when he runs it falls to
    ajar.current = mind.state === 'busy' ? doorAjar(mind.work) : mind.state === 'frozen' ? was : Math.max(0, was - dt * 6)
    if (was > 0.25 && ajar.current <= 0.002) slam(away)
  })

  const cover = plan.cover
  return (
    <>
      <primitive object={built.rig.root} />
      {built.things && (
        <mesh geometry={built.things} material={built.look} position={[plan.spot.x, built.floor(plan.spot.x, plan.spot.z), plan.spot.z]} rotation={[0, plan.facing, 0]} castShadow raycast={() => null} />
      )}
      {built.mound && cover.kind === 'round' && (
        <mesh geometry={built.mound} material={built.snow} position={[cover.x, groundAt(cover.x, cover.z), cover.z]} rotation={[0, plan.name.length, 0]} receiveShadow raycast={() => null} />
      )}
      {plan.motion === 'slam' && <SlammedDoor ajar={ajar} />}
    </>
  )
}
