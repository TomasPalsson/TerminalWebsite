'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useSceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { meshesOf, plainGeometry, useCreature } from '../creatures/models'
import { viewFrom } from '../creatures/sight'
import { Pacer, poseEvery, thrift } from '../creatures/thrift'
import { seat } from '../seat'
import { groundAt } from '../terrain'
import { PawPrints, SnowBurst } from './foxEffects'
import { detailMaterial, furMaterial, shadowMaterial } from './foxFur'
import { dressFox, type FoxParts } from './foxDress'
import { foxGoal } from './foxGoal'
import { FoxLife } from './foxLife'
import { foxUniforms, type FoxUniforms } from './foxRig'
import { chirr, whistle, yip } from './foxSound'
import type { Quality } from '../../quality'

/** Shells of fur when it is close; fewer as it gets further away */
const SHELLS: Record<Quality, number> = { high: 12, medium: 10, low: 7, minimal: 4 }
/** Distance in metres to the camera, and the share of shells drawn from there on */
const LOD: [number, number][] = [[6, 1], [16, 0.6], [45, 0.36], [140, 0.2]]
const IDENTITY = new THREE.Matrix4()
const AT = new THREE.Vector3()
const FAR_AWAY = -500
const CALL_SIZE: [number, number, number] = [0.7, 0.7, 0.7]
/** Nearer than this (metres) the fox is never spared; out of sight it is stepped every so many seconds */
const NEAR = 8
const UNSEEN = 0.1

function shellsFor(distance: number, shells: number) {
  const share = LOD.find(([limit]) => distance < limit)?.[1] ?? 0.12
  return Math.max(2, Math.round(shells * share))
}

/** The fox's coat in shells, the bare skin that throws its shadow, and its eyes */
export function FoxBody({ uniforms, parts, map, shells }: { uniforms: FoxUniforms; parts: FoxParts; map: THREE.Texture | null; shells: number }) {
  const coat = useMemo(() => furMaterial(uniforms, map), [uniforms, map])
  const details = useMemo(() => detailMaterial(uniforms), [uniforms])
  const shadow = useMemo(() => shadowMaterial(uniforms), [uniforms])
  const fur = useRef<THREE.InstancedMesh>(null)
  const depth = useRef(uniforms.uShells)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const m = fur.current
    if (!m) return
    for (let i = 0; i < shells; i++) m.setMatrixAt(i, IDENTITY)
    m.instanceMatrix.needsUpdate = true
  }, [shells])
  // Fewer layers of coat the further away it is
  useFrame(() => {
    const m = fur.current
    if (!m) return
    m.count = Math.min(shells, shellsFor(m.getWorldPosition(AT).distanceTo(camera.position), shells))
    depth.current.value = m.count
  })
  return (
    <>
      <instancedMesh ref={fur} args={[parts.fur, coat, shells]} receiveShadow />
      <mesh geometry={parts.fur} customDepthMaterial={shadow} castShadow>
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
      <mesh geometry={parts.details} material={details} />
    </>
  )
}

/** Everything the fox does is decided here, once a frame, from where the visitor stands */
function useFoxLife(uniforms: FoxUniforms, group: React.RefObject<THREE.Group | null>, call: React.RefObject<THREE.Group | null>) {
  const life = useRef<FoxLife | null>(null)
  const world = useRef({ visitor: { x: 0, z: 0 }, seated: false, ground: groundAt, goal: foxGoal.target })
  const camera = useThree((s) => s.camera)
  const pacer = useMemo(() => new Pacer(), [])
  useFrame(({ clock }, delta) => {
    const g = group.current
    if (!g) return
    const w = world.current
    w.visitor.x = camera.position.x
    w.visitor.z = camera.position.z
    w.seated = seat.eye !== null
    w.goal = foxGoal.target
    life.current ??= new FoxLife(w.visitor, groundAt)
    const f = life.current
    const b = f.brain
    // Out of sight it is thought about ten times a second, and far off it is posed as seldom as any animal is
    const view = viewFrom(camera)
    const away = g.position.distanceTo(camera.position)
    const seen = away < NEAR || view.holds(g.position, 2 + away * 0.3)
    const dt = pacer.take(delta, !thrift.on ? 0 : seen ? poseEvery(view.quality, away) : UNSEEN)
    if (dt > 0) {
      f.step(dt, clock.elapsedTime, w, uniforms)
      g.position.set(b.x, b.y, b.z)
      g.rotation.set(-b.tilt * 0.8, b.heading, 0, 'YXZ')
    }
    const distance = Math.hypot(b.x - camera.position.x, b.z - camera.position.z)
    placeCall(call.current, camera, distance, AT.set(b.x, b.y + 0.3, b.z))
  })
  return life
}

/** The thing you point at to call the fox hangs in reach on the line towards it, so only looking at it can hit it */
function placeCall(group: THREE.Group | null, camera: THREE.Camera, distance: number, fox: THREE.Vector3) {
  if (!group) return
  if (distance > 6 && distance < 70) group.position.copy(camera.position).addScaledVector(fox.sub(camera.position).normalize(), 2.9)
  else group.position.set(0, FAR_AWAY, 0)
}

export function Fox() {
  const quality = useSceneStore((s) => s.quality)
  const shells = SHELLS[quality]
  const uniforms = useMemo(() => foxUniforms(shells), [shells])
  const model = useCreature('fox')
  const skin = meshesOf(model.scene)[0]
  const parts = useMemo(() => dressFox(plainGeometry(skin)), [skin])
  const map = (skin.material as THREE.MeshStandardMaterial).map
  useEffect(() => () => void [parts.fur, parts.details].forEach((g) => g.dispose()), [parts])
  const group = useRef<THREE.Group>(null)
  const call = useRef<THREE.Group>(null)
  const yipping = useRef(0)
  useEffect(() => () => window.clearTimeout(yipping.current), [])
  const life = useFoxLife(uniforms, group, call)
  const pet = useMemo<Touch>(() => ({ label: 'Fox · pet it', only: 'walk', act: () => {
    life.current?.brain.pet()
    chirr()
  } }), [life])
  const callIt = useMemo<Touch>(() => ({ label: 'Fox · call it', only: 'walk', act: () => {
    life.current?.brain.call()
    whistle()
    window.clearTimeout(yipping.current)
    yipping.current = window.setTimeout(yip, 1400)
  } }), [life])
  return (
    <>
      <group ref={group}>
        <Touchable touch={pet}>
          <FoxBody uniforms={uniforms} parts={parts} map={map} shells={shells} />
        </Touchable>
      </group>
      <group ref={call} position={[0, FAR_AWAY, 0]}>
        <Touchable touch={callIt} size={CALL_SIZE} />
      </group>
      <PawPrints />
      <SnowBurst />
    </>
  )
}
