'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useSolids } from '../colliders'
import { meshesOf, useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { useLamp, type Lamp } from '../lamps'
import { seat, sitDown } from '../seat'
import { bySize, useNearShadow } from '../shade'
import { levelOf } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { coalsGeometry, coalsMaterial, sparkGeometry, sparkMaterial } from './campfireEmbers'
import { flameGeometry, flameMaterial } from './campfireFlame'
import { groundGeometry, groundMaterial } from './campfireGround'
import {
  FIRE, HEARD, LOG_LENGTH, SEAT_EYES, crackleGain, fireLevel, fireState, flareEnvelope, nextCrackleDelay, panOf, seatAt, steamLevel,
} from './campfireMath'
import { KETTLE_AT } from './campfireProps'
import { scannedParts, solidsAround, spot, staticParts, ukuleleBase } from './campfireSet'
import { dressedWith, propPictures } from './dressLook'
import { fireUniforms, heatedMaterial } from './campfireShaders'
import { crackle } from './campfireSound'
import { smokeGeometry, smokeMaterial } from './campfireSmoke'

const [FX, FZ] = [FIRE.x, FIRE.z]
const GROUND = levelOf('campfire')
/** How far from the fire the logs, the tripod and their shadows go */
const SHADOW_REACH = 5
/** The tripod over the fire is the tallest thing here, in metres */
const TALLEST = 1.6
const SOLIDS = solidsAround(FX, FZ)

/** The photograph of burnt ground, as camp.glb carries it on a square of its own */
const burntPicture = (model: THREE.Object3D) => ((meshesOf(model).find((mesh) => mesh.name === 'ground') as THREE.Mesh).material as THREE.MeshStandardMaterial).map as THREE.Texture

/** What holds still, as two views of one geometry: what throws the moon's shadow, and the mug, the pegs and the pebbles, which do not */
function staticsOf(camp: THREE.Object3D): { statics: THREE.BufferGeometry; trifles: THREE.BufferGeometry | null } {
  const [made, scanned] = [staticParts(), scannedParts(camp)]
  const { casting, small } = bySize(dressedWith(made, scanned), [...made, ...scanned.map((shape) => ({ shape }))])
  return { statics: casting, trifles: small }
}

/**
 * The flames, the sparks and the smoke are moved by their shaders, so each is culled by a ball of the fire's own
 * space that holds all they do: smoke climbs twelve metres in its ten seconds and leans five down the wind.
 */
const AIR = new THREE.Sphere(new THREE.Vector3(1.5, 6, 0.5), 9.5)
const inAir = <T extends THREE.BufferGeometry>(shape: T): T => {
  shape.boundingSphere = AIR
  return shape
}

/** Everything drawn, built once: seven meshes */
function useFireParts() {
  const scans = useScans()
  const { scene: camp } = useCreature('camp')
  const parts = useMemo(
    () => ({
      ...staticsOf(camp),
      heated: heatedMaterial(new THREE.Vector3(FX, GROUND + 0.4, FZ), { scans, props: propPictures(camp) }),
      ground: groundGeometry(),
      groundMaterial: groundMaterial(burntPicture(camp)),
      coals: coalsGeometry(),
      coalsMaterial: coalsMaterial(),
      flames: inAir(flameGeometry()),
      flameMaterial: flameMaterial(),
      sparks: inAir(sparkGeometry()),
      sparkMaterial: sparkMaterial(),
      smoke: inAir(smokeGeometry()),
      smokeMaterial: smokeMaterial(),
    }),
    [scans, camp]
  )
  useEffect(
    () => () => Object.values(parts).forEach((p) => p?.dispose()),
    [parts]
  )
  return parts
}

/** Drives the shared uniforms and the crackle from the clock, once a frame */
function useFireClock() {
  const wait = useRef(1.5)
  useFrame((state, delta) => {
    const now = worldUniforms.uTime.value
    fireUniforms.uHeat.value = fireLevel(now)
    fireUniforms.uFlare.value = flareEnvelope(now - fireState.flareAt)
    fireUniforms.uSteam.value = steamLevel(now - fireState.steamAt)
    const lens = state.camera as THREE.PerspectiveCamera
    fireUniforms.uRes.value = (state.size.height * state.viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(lens.fov) / 2))
    wait.current -= delta
    if (wait.current > 0) return
    wait.current = nextCrackleDelay(Math.random()) * (fireState.flareAt > now - 8 ? 0.35 : 1)
    const [dx, dz] = [FX - state.camera.position.x, FZ - state.camera.position.z]
    const distance = Math.hypot(dx, dz)
    if (distance < HEARD && sceneStore.getState().sound) crackle(crackleGain(distance), panOf(dx, dz, state.camera.rotation.y))
  })
}

/** A lamp that breathes with the flames and leaps when they are fed */
function useFireLamp() {
  const lamp = useMemo<Lamp>(
    () => ({ at: [FX, GROUND + 0.4, FZ], color: '#ff9448', intensity: 17, distance: 15, level: () => fireLevel(worldUniforms.uTime.value) }),
    []
  )
  useLamp(lamp)
}

/** Set when somebody sits; the next frame with the eyes arrived turns the head to the fire, once */
const sitting = { turn: false }

/** Sitting down turns the head to the flames once the eyes have arrived; looking about stays free */
function useSitLook() {
  useFrame(({ camera }) => {
    if (!sitting.turn) return
    if (!seat.eye) {
      sitting.turn = false
      return
    }
    if (camera.position.distanceTo(seat.eye) > 0.25) return
    camera.lookAt(FX, GROUND + 0.75, FZ)
    sitting.turn = false
  })
}

const feed = () => {
  const now = worldUniforms.uTime.value
  fireState.flareAt = now
  fireState.logAt = now
  fireUniforms.uBurstAt.value = now
  fireUniforms.uLogAt.value = now
}

const TOUCHES: Record<'fire' | 'wood' | 'kettle' | 'ukulele', Touch> = {
  fire: { label: 'Fire · put a log on', act: feed, fx: 'flare' },
  wood: { label: 'Firewood · put a log on the fire', act: feed, fx: 'flare' },
  kettle: { label: 'Kettle · let it whistle', act: () => void (fireState.steamAt = worldUniforms.uTime.value), fx: 'whistle' },
  ukulele: { label: 'Ukulele · strum', fx: 'strum' },
}

/** Each log, once, to sit on: the eyes land above its middle, a little toward the back */
const SEATS = [0, 1, 2].map((i) => {
  const { x, z, turn } = seatAt(i)
  const back = 0.05
  const touch: Touch = {
    label: 'Log · sit by the fire',
    only: 'walk',
    act: () => {
      sitDown(FX + x + Math.sin(turn) * back, GROUND + SEAT_EYES, FZ + z + Math.cos(turn) * back)
      sitting.turn = true
    },
  }
  return { x: FX + x, z: FZ + z, turn, touch }
})

function Touches() {
  const uke = ukuleleBase()
  const stack = spot(-2.38, 3.05)
  return (
    <>
      <Touchable touch={TOUCHES.fire} at={[FX, GROUND + 0.55, FZ]} size={[1.5, 1.2, 1.5]} />
      <Touchable touch={TOUCHES.wood} at={[FX + stack[0], GROUND + 0.4, FZ + stack[2]]} size={[1.1, 0.9, 1.1]} />
      <Touchable touch={TOUCHES.kettle} at={[FX + KETTLE_AT[0], GROUND + KETTLE_AT[1], FZ + KETTLE_AT[2]]} size={[0.6, 0.45, 0.45]} />
      <Touchable touch={TOUCHES.ukulele} at={[uke.x + FX - Math.sin(uke.turn) * 0.1, GROUND + 0.3, uke.z + FZ - Math.cos(uke.turn) * 0.1]} size={[0.28, 0.6, 0.28]} />
      {SEATS.map(({ x, z, turn, touch }, i) => (
        <group key={i} position={[x, GROUND + 0.28, z]} rotation={[0, turn, 0]}>
          <Touchable touch={touch} size={[LOG_LENGTH, 0.6, 0.62]} />
        </group>
      ))}
    </>
  )
}

/** A campfire in a ring of stones on trodden ground: three sitting logs, a kettle on a tripod, a ukulele, firewood and a fountain of sparks */
export function Campfire() {
  const p = useFireParts()
  useSolids(SOLIDS)
  useFireLamp()
  useFireClock()
  useSitLook()
  const shade = useNearShadow<THREE.Mesh>(FX, FZ, SHADOW_REACH, TALLEST)
  return (
    <>
      <group position={[FX, GROUND, FZ]}>
        <mesh ref={shade} geometry={p.statics} material={p.heated} castShadow receiveShadow />
        {p.trifles && <mesh geometry={p.trifles} material={p.heated} receiveShadow />}
        <mesh geometry={p.ground} material={p.groundMaterial} position={[0, 0.045, 0]} renderOrder={1} />
        <mesh geometry={p.coals} material={p.coalsMaterial} />
        <mesh geometry={p.flames} material={p.flameMaterial} renderOrder={3} />
        <points geometry={p.sparks} material={p.sparkMaterial} renderOrder={4} />
        <mesh geometry={p.smoke} material={p.smokeMaterial} renderOrder={5} />
      </group>
      <Touches />
    </>
  )
}
