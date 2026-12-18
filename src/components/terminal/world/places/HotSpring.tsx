'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { useCreature } from '../creatures/models'
import { useScans } from '../scans'
import { sceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import { useDecks, useSolids, type Solid } from '../colliders'
import { useLamp, type Lamp } from '../lamps'
import { seat, sitDown } from '../seat'
import { flameMaterial } from './springFlame'
import { stillGeometry } from './springGeo'
import { candleParts, candlesOn, duckParts, flameGeometry, screenParts, sundryParts } from './springProps'
import { CENTER, GROUND, SEAT, WATER, poolRadius, polar, ringStones, slabAt, stepDecks, stoneSolids, furnitureSolids, STEPS } from './springShape'
import { bubbles, drip, splash } from './springSound'
import { steamGeometry, steamMaterial } from './springSteam'
import { createWater } from './springWater'
import { stoneLook } from './stoneLook'
import { rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

const RING = ringStones()
const SOLIDS: Solid[] = [...stoneSolids(RING), ...furnitureSolids()]
const DECKS = stepDecks()
const CANDLES = candlesOn(RING)
const [DUCK_X, DUCK_Z] = [0.55, -0.35]
/** The pale crust the water leaves where it stands against stone and earth */
const SINTER = { y: WATER, reach: 0.13, tint: [0.5, 0.54, 0.5] as [number, number, number], rough: 0.6 }

/** Somebody sitting in the water hears a drop now and then, and bubbles */
function useSoundsWhileSitting() {
  const next = useRef(0)
  useFrame(({ clock }) => {
    const now = clock.elapsedTime
    if (!seat.eye || now < next.current) return
    const near = Math.hypot(seat.eye.x - CENTER.x, seat.eye.z - CENTER.z) < poolRadius(0) + 0.5
    next.current = now + 2 + Math.random() * 4
    if (!near || !sceneStore.getState().sound) return
    if (Math.random() < 0.55) drip()
    else bubbles()
  })
}

/** A rubber duck turning slowly on the water, bobbing as the swirls pass under it */
function Duck({ geometry, onTouch }: { geometry: THREE.BufferGeometry; onTouch: () => void }) {
  const bob = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = bob.current
    if (!g) return
    g.position.set(Math.sin(t * 0.21) * 0.1, Math.sin(t * 1.3) * 0.012, Math.cos(t * 0.17) * 0.1)
    g.rotation.set(Math.sin(t * 0.9) * 0.05, t * 0.12, Math.sin(t * 1.1 + 1) * 0.06)
  })
  return (
    <Touchable touch={{ label: 'Rubber duck · give it a squeeze', fx: 'squeak', motion: 'hop', act: onTouch }} at={[DUCK_X, WATER, DUCK_Z]} size={[0.4, 0.3, 0.4]}>
      <group ref={bob}>
        <mesh geometry={geometry}>
          <meshStandardMaterial vertexColors roughness={0.3} emissive="#6a2e00" />
        </mesh>
      </group>
    </Touchable>
  )
}

/** Light for the pool: turquoise from the water, warm from the candles */
function useSpringLamps() {
  const lamps = useMemo<Lamp[]>(() => {
    const at = (x: number, y: number, z: number): [number, number, number] => [CENTER.x + x, GROUND + y, CENTER.z + z]
    const [sx, sz] = polar(STEPS, poolRadius(STEPS) + 0.3)
    const [ex, ez] = polar(-0.25, poolRadius(-0.25) + 0.4)
    const flicker = (k: number) => () => 0.88 + 0.12 * Math.sin(performance.now() * 0.009 + k) * Math.sin(performance.now() * 0.0037 + k * 2)
    return [
      { at: at(0, 0.5, 0), color: '#35e0c4', intensity: 3, distance: 9, level: () => 0.85 + 0.15 * Math.sin(performance.now() * 0.0004) },
      { at: at(sx, 0.7, sz), color: '#ffad5c', intensity: 1.2, distance: 5.5, level: flicker(1) },
      { at: at(ex, 0.7, ez), color: '#ffad5c', intensity: 1.8, distance: 5.5, level: flicker(4) },
    ]
  }, [])
  useLamp(lamps[0])
  useLamp(lamps[1])
  useLamp(lamps[2])
}

/** What touching the water does: a ring where the visitor stands nearest, a splash, or sitting down in it */
function useTouches(water: ReturnType<typeof createWater>) {
  const camera = useThree((s) => s.camera)
  const ring = (strength: number) => {
    const [dx, dz] = [camera.position.x - CENTER.x, camera.position.z - CENTER.z]
    const d = Math.hypot(dx, dz) || 1
    const reach = Math.min(1.1, d)
    water.ripple((dx / d) * reach, (dz / d) * reach, strength)
  }
  const dip = () => {
    ring(1)
    splash(1)
  }
  const getIn = () => {
    water.ripple(0, SEAT[2] - CENTER.z - 0.3, 1.4)
    splash(1.3)
    sitDown(...SEAT)
  }
  return { dip, getIn, ring }
}

/** The hot spring: wet stones, steaming milky water, a changing screen, candles, a duck */
export function HotSpring() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const still = useMemo(() => stillGeometry(unitShapes(rocks), [...screenParts(), ...sundryParts(), ...candleParts(CANDLES)]), [rocks])
  const look = useMemo(() => stoneLook({ scans, rocks: rockPictures(rocks), line: SINTER, key: 'spring' }), [scans, rocks])
  const flames = useMemo(() => flameGeometry(CANDLES), [])
  const flame = useMemo(() => flameMaterial(), [])
  const duck = useMemo(() => mergeParts(duckParts()), [])
  const water = useMemo(() => createWater(WATER), [])
  const steam = useMemo(() => steamGeometry(), [])
  const steamLook = useMemo(() => steamMaterial(), [])
  // Everything made by hand goes back when the spring leaves the stage
  useEffect(() => {
    const things = [still, look, flames, flame, duck, water.geometry, water.material, steam, steamLook]
    return () => things.forEach((t) => t.dispose())
  }, [still, look, flames, flame, duck, water, steam, steamLook])
  useSolids(SOLIDS)
  useDecks(DECKS)
  useSoundsWhileSitting()

  useSpringLamps()
  const { dip, getIn, ring } = useTouches(water)
  const step = slabAt(1)

  return (
    <group position={[CENTER.x, GROUND, CENTER.z]}>
      <mesh geometry={still} material={look} receiveShadow />
      <mesh geometry={flames} material={flame} frustumCulled={false} />
      <mesh geometry={water.geometry} material={water.material} />
      <mesh geometry={steam} material={steamLook} frustumCulled={false} />
      <Duck geometry={duck} onTouch={() => ring(0.6)} />
      <Touchable touch={{ label: 'Hot spring · dip a hand in', act: dip, only: 'walk' }} at={[0, WATER, 0]} size={[3.4, 0.25, 3.4]} />
      <Touchable touch={{ label: 'Hot spring · get in', act: getIn, only: 'walk' }} at={[step.x, 0.25, step.z]} size={[1.2, 0.5, 1.2]} />
    </group>
  )
}
