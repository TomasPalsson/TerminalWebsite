'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Glow } from '../../room/Glow'
import { Touchable } from '../../touch/Touchable'
import { useSolids } from '../colliders'
import { useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { tollForLights } from '../lightHunt'
import { useScans } from '../scans'
import { STACK_AT, STACK_SIZE } from './churchBack'
import { RINGING, hourTurned, strokes, swing } from './churchBell'
import { BELL, FACING, FLOOR, GATE, LANTERN, NAVE, SITE, SOLIDS, landAt, toWorld } from './churchLayout'
import { toll } from './churchSound'
import { bellGeometry, flameGeometry, stillGeometry } from './churchYard'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

const flicker = () => 0.9 + 0.1 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0047 + 2)
const LAMP_AT = toWorld(LANTERN.x, LANTERN.z)
const LAMP: Lamp = { at: [LAMP_AT.x, FLOOR + LANTERN.y, LAMP_AT.z], color: '#ffad5c', intensity: 2.8, distance: 8, level: flicker }
const BELL_AT = new THREE.Vector3(toWorld(BELL.x, BELL.z).x, FLOOR + BELL.y, toWorld(BELL.x, BELL.z).z)
/**
 * The hit box is the bell, the rope led down to the post, and the gateway under them down to the snow, which lies
 * well below the church's floor here: so the rope is found by somebody standing at the gate, on a phone too
 */
const GATE_SNOW = landAt(0, GATE.z) + 0.2
const HIT_TOP = 3.05
const HIT_AT: [number, number, number] = [0.15, (GATE_SNOW + HIT_TOP) / 2, GATE.z]
const HIT_SIZE: [number, number, number] = [1.6, HIT_TOP - GATE_SNOW, 1.8]
/** No water stands against anything here: the line the stone material draws is put out of sight */
const NO_WATER = { y: -50, reach: 0.1, tint: [0.3, 0.3, 0.3] as [number, number, number], rough: 0.8 }
/** Whoever walks round the back walks round the stacked sods too */
const IN_THE_WAY = [...SOLIDS, { ...toWorld(STACK_AT.x, STACK_AT.z), w: STACK_SIZE.w, d: STACK_SIZE.d, turn: FACING }]
/** How hard the bell is struck when the hour turns, against a pull on the rope */
const HOUR_STROKE = 0.7
/** When the bell was last set swinging (the frame clock's seconds), the visitor's clock when last read, and when that was */
type Rung = { at: number; hour: number; checked: number }

/** The gate bell: a pull on its rope sets it swinging and tolling, and it tolls once by itself when the visitor's hour turns */
function GateBell({ look }: { look: THREE.Material }) {
  const shape = useMemo(() => bellGeometry(), [])
  const bell = useRef<THREE.Mesh>(null)
  const rung = useRef<Rung>({ at: -Infinity, hour: 0, checked: 0 })
  const far = useRef(0)
  const clock = useThree((three) => three.clock)
  useEffect(() => () => shape.dispose(), [shape])

  useFrame(({ camera }) => {
    const state = rung.current
    far.current = camera.position.distanceTo(BELL_AT)
    // Once a second is often enough to notice that the hour has turned
    if (clock.elapsedTime - state.checked > 1) {
      const now = Date.now()
      if (state.hour && hourTurned(state.hour, now)) {
        state.at = clock.elapsedTime
        toll(HOUR_STROKE, far.current)
      }
      state.hour = now
      state.checked = clock.elapsedTime
    }
    const since = clock.elapsedTime - state.at
    if (bell.current && since < RINGING + 1) bell.current.rotation.x = swing(since)
  })

  const touch = useMemo(
    () => ({
      label: 'Churchyard bell · toll it',
      act: () => {
        rung.current.at = clock.elapsedTime
        for (const stroke of strokes()) toll(stroke.strength, far.current, stroke.at)
        // The lost lights answer the bell
        tollForLights()
      },
    }),
    [clock]
  )
  return (
    <>
      <mesh ref={bell} geometry={shape} material={look} position={[BELL.x, BELL.y, BELL.z]} raycast={() => null} />
      <Touchable touch={touch} at={HIT_AT} size={HIT_SIZE} />
    </>
  )
}

/**
 * A turf church on the low rise west of the cabin: a tarred timber front with white trim and a cross, sod walls and
 * roof under snow, one warm window and a lantern by the door, and a dry-stone wall round a churchyard of leaning
 * crosses. The bell hangs in the gate.
 */
export function Church() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const still = useMemo(() => stillGeometry(unitShapes(rocks)), [rocks])
  const look = useMemo(() => stoneLook({ scans, rocks: rockPictures(rocks), line: NO_WATER, key: 'church', tar: 1 }), [scans, rocks])
  const flame = useMemo(() => flameGeometry(), [])
  useEffect(
    () => () => {
      for (const thing of [still, look, flame]) thing.dispose()
    },
    [still, look, flame]
  )
  useSolids(IN_THE_WAY)
  useLamp(LAMP)

  return (
    <group position={[SITE.x, FLOOR, SITE.z]} rotation={[0, FACING, 0]}>
      <mesh geometry={still} material={look} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={flame} position={[LANTERN.x, LANTERN.y, LANTERN.z]} raycast={() => null}>
        <meshBasicMaterial color={[5, 2.6, 1]} toneMapped={false} />
      </mesh>
      <Glow at={[LANTERN.x * 0.7, landAt(0, NAVE.l / 2 + 0.9) + 0.07, NAVE.l / 2 + 1.0]} size={[3.6, 3.6]} turn={[-Math.PI / 2, 0, 0]} color="#ff9a45" level={() => 0.22 * flicker()} />
      <GateBell look={look} />
    </group>
  )
}
