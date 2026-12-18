'use client'

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeParts, type Part } from '../../room/geometry'
import { Glow } from '../../room/Glow'
import { sceneStore } from '../../sceneStore'
import { PLACES, SEA_LEVEL, groundAt, levelOf } from '../terrain'
import { WINDOW as PANE, Z_NORTH } from './cabinDims'
import { WINDOW as CHURCH_WINDOW } from './churchBuild'
import { FACING, FLOOR, NAVE, SITE } from './churchLayout'
import { catProwls, ladAbout, newYear, shoeHolds, thirteenth, yuleNow, yuletide } from './yuleCalendar'
import { CIRCLE, gathered, gathering, stillThere } from './yuleGathering'
import { YuleCat } from './yuleCat'
import { woolLook } from './yuleFigure'
import { YuleLad } from './yuleLad'
import { planOf } from './yuleLads'
import { lay, soleShape, trail } from './yulePrints'
import { FLAME, candle, leafBread, paperStar, shoe } from './yuleProps'
import { dancers, rockets } from './yuleSky'
import { yuleTier } from './yuleTier'

const placed = (parts: Part[], x: number, y: number, z: number, turn = 0): Part[] =>
  parts.map((p) => ({ shape: p.shape.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(p.turn ?? [0, 0, 0]))).setPosition(...(p.at ?? [0, 0, 0]))), color: p.color, at: [x, y, z], turn: [0, turn, 0] }))

/** The foot of the window's opening, where a candle stands, and the top of the snow on the sill outside, where the shoe does */
const [LEDGE, SILL] = [PANE.y - PANE.h / 2 + 0.03, PANE.y - PANE.h / 2 + 0.03]
const CANDLE_AT: [number, number, number] = [0.52, LEDGE, PANE.z - 0.07]

/** The cabin window from outside: a child's shoe on the sill in December, and through Advent a candle and a round of leaf bread */
function WindowDressing({ date }: { date: Date }) {
  const holds = shoeHolds(date)
  const advent = yuletide(date)
  const built = useMemo(() => {
    const parts = [
      ...(holds ? placed(shoe(holds), PANE.x - 1.55, SILL - 0.03, Z_NORTH - 0.11, 0.35) : []),
      ...(advent ? [...placed(candle(), ...CANDLE_AT), ...placed(leafBread(), -0.52, PANE.y + 0.42, PANE.z - 0.05, Math.PI)] : []),
    ]
    return parts.length ? { shape: mergeParts(parts), look: woolLook(0.5), flame: new THREE.ConeGeometry(0.014, 0.05, 6) } : null
  }, [holds, advent])
  useEffect(() => () => void (built && [built.shape, built.look, built.flame].forEach((thing) => thing.dispose())), [built])
  if (!built) return null
  return (
    <>
      <mesh geometry={built.shape} material={built.look} raycast={() => null} />
      {advent && (
        <mesh geometry={built.flame} position={[CANDLE_AT[0], CANDLE_AT[1] + FLAME, CANDLE_AT[2]]} raycast={() => null}>
          <meshBasicMaterial color={[6, 3.2, 1.1]} toneMapped={false} />
        </mesh>
      )}
    </>
  )
}

/** A lit paper star in the church's window over the door, as hangs in every window in the land through Advent */
function ChurchStar() {
  const shape = useMemo(() => paperStar(0.21), [])
  useEffect(() => () => shape.dispose(), [shape])
  return (
    <group position={[SITE.x, FLOOR, SITE.z]} rotation={[0, FACING, 0]}>
      <mesh geometry={shape} position={[0, CHURCH_WINDOW.y, NAVE.l / 2 + 0.11]} raycast={() => null}>
        <meshBasicMaterial color={[3.4, 1.5, 0.5]} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/** Across the fjord, on the far shore: where the bonfire is lit and the rockets go up */
const FAR_SHORE: [number, number, number] = [-30, SEA_LEVEL + 2, -360]
const blaze = () => 0.75 + 0.25 * Math.sin(performance.now() * 0.006) * Math.sin(performance.now() * 0.0023 + 2)

/** New Year's Eve: the bonfire on the far shore all evening, its light on the water, and rockets round the visitor's own midnight */
function NewYear() {
  const [now, setNow] = useState(() => newYear(yuleNow()))
  const checked = useRef(0)
  const built = useMemo(() => rockets(yuleTier(sceneStore.getState().quality).sparks), [])
  useEffect(() => () => [built.shape, built.look].forEach((thing) => thing.dispose()), [built])
  useFrame(({ clock }) => {
    // The hour is the visitor's: looked at every few seconds, since midnight may come while they stand here
    if (clock.elapsedTime - checked.current < 5) return
    checked.current = clock.elapsedTime
    const next = newYear(yuleNow())
    if (next.bonfire !== now.bonfire || next.rockets !== now.rockets) setNow(next)
  })
  const [x, y, z] = FAR_SHORE
  return (
    <>
      {now.bonfire && (
        <>
          <Glow at={[x + 40, y + 5, z]} size={[34, 30]} color="#ff7a2a" level={() => 1.5 * blaze()} />
          <Glow at={[x + 40, SEA_LEVEL + 0.06, z + 150]} size={[14, 290]} turn={[-Math.PI / 2, 0, 0]} color="#ff6a20" level={() => 0.22 * blaze()} />
        </>
      )}
      {now.rockets && <points geometry={built.shape} material={built.look} position={[x, y, z]} raycast={() => null} />}
    </>
  )
}

/** The thirteenth night, when the hidden people move house: their lights go round the elf rock */
function ElfDance() {
  const built = useMemo(() => dancers(yuleTier(sceneStore.getState().quality).dancers, 3.3), [])
  useEffect(() => () => [built.shape, built.look].forEach((thing) => thing.dispose()), [built])
  return <points geometry={built.shape} material={built.look} position={[PLACES.elfrock.x, levelOf('elfrock'), PLACES.elfrock.z]} raycast={() => null} />
}

/** Past this the ring is not drawn at all: at night nobody could pick out a figure so small */
const RING_SEEN = 130
const [TOWARDS, LOOKING] = [new THREE.Vector3(), new THREE.Vector3()]

/** The lads not at their mischief today, round their embers by the elf rock: there only while nobody comes up unseen */
function Gathering({ date }: { date: Date }) {
  const built = useMemo(() => {
    const look = woolLook()
    return { look, shape: gathering(gathered(date), yuleTier(sceneStore.getState().quality).gathered, look) }
  }, [date])
  const whole = useRef<THREE.Group>(null)
  const there = useRef(true)
  useEffect(() => () => [built.shape, built.look].forEach((thing) => thing?.dispose()), [built])
  const y = groundAt(CIRCLE.x, CIRCLE.z)
  useFrame(({ camera }) => {
    if (!whole.current) return
    TOWARDS.set(CIRCLE.x, y + 0.6, CIRCLE.z).sub(camera.position)
    const far = TOWARDS.length()
    const inView = TOWARDS.normalize().dot(camera.getWorldDirection(LOOKING)) > 0.75
    there.current = stillThere(there.current, far, inView)
    whole.current.visible = there.current && far < RING_SEEN
  })
  if (!built.shape) return null
  return (
    <group ref={whole} position={[CIRCLE.x, y, CIRCLE.z]}>
      <mesh geometry={built.shape} material={built.look} castShadow raycast={() => null} />
      <mesh position={[0, 0.04, 0]} scale={[1, 0.35, 1]} raycast={() => null}>
        <sphereGeometry args={[0.16, 7, 4]} />
        <meshBasicMaterial color={[2.4, 0.7, 0.18]} toneMapped={false} />
      </mesh>
      <Glow at={[0, 0.03, 0]} size={[3.4, 3.4]} turn={[-Math.PI / 2, 0, 0]} color="#ff7a2a" level={() => 0.5 * blaze()} />
    </group>
  )
}

/** Small boots went this way, back to the mountains */
function Bootprints() {
  const built = useMemo(() => {
    const prints = trail(yuleTier(sceneStore.getState().quality).prints)
    const mesh = new THREE.InstancedMesh(soleShape(), new THREE.MeshBasicMaterial({ color: '#16233a', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), prints.length)
    lay(mesh, prints)
    mesh.raycast = () => null
    return mesh
  }, [])
  useEffect(
    () => () => {
      built.geometry.dispose()
      ;(built.material as THREE.Material).dispose()
      built.dispose()
    },
    [built]
  )
  return <primitive object={built} />
}

/**
 * Yule, by the visitor's own calendar (yuleCalendar.ts): the lad who came down from the mountains last night at his
 * mischief and the rest of those down from the mountains by the elf rock, or boot prints when none is about; a shoe in the cabin window; the Yule Cat on the rim of the valley;
 * a candle, leaf bread and a paper star through Advent; a bonfire and rockets at New Year; elf lights on the
 * thirteenth. None of it is on the map and none of it is told: it is there for whoever comes on the right day.
 */
export function Yule() {
  const date = useMemo(() => yuleNow(), [])
  const about = ladAbout(date)
  const eve = date.getMonth() === 11 ? date.getDate() === 31 : date.getMonth() === 0 && date.getDate() === 1
  return (
    <>
      {about ? <YuleLad plan={planOf(about.lad)} /> : <Bootprints />}
      {about && <Gathering date={date} />}
      <WindowDressing date={date} />
      {yuletide(date) && <ChurchStar />}
      {catProwls(date) && (
        <Suspense fallback={null}>
          <YuleCat />
        </Suspense>
      )}
      {eve && <NewYear />}
      {thirteenth(date) && <ElfDance />}
    </>
  )
}
