'use client'

import React, { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { mergeParts } from '../../room/geometry'
import { sceneStore } from '../../sceneStore'
import { Touchable } from '../../touch/Touchable'
import type { Touch } from '../../touch/touches'
import { useDecks, useSolids, type Deck, type Solid } from '../colliders'
import { useCreature } from '../creatures/models'
import { useLamp, type Lamp } from '../lamps'
import { useScans } from '../scans'
import { sitDown } from '../seat'
import { useNearShadow } from '../shade'
import { SEA_LEVEL } from '../terrain'
import { lightState } from './lighthouseBehaviour'
import { volumeGeometry, volumeMaterial } from './lighthouseBeam'
import { flagGeometry, flagMaterial } from './lighthouseFlag'
import { stones, weather } from './lighthouseGeometry'
import { playHorn } from './lighthouseHorn'
import { GROUND, LAMP_Y, SITE, YAW, gallerySeat, toWorld } from './lighthouseLayout'
import { lensParts } from './lighthouseLens'
import { HUT_SOLID, WINDOW_AT, hutParts } from './lighthouseHut'
import { useRig } from './lighthouseRig'
import { driftParts, mooringParts, rimParts, strewnParts, wallLayout } from './lighthouseShore'
import { towerParts } from './lighthouseTower'
import { DOOR_AT, FLAG_AT, HORN, STEPS, SWITCH_AT, doorParts, hornParts, poleParts } from './lighthouseYard'
import { stoneLook } from './stoneLook'
import { mergeKinds, rockPictures } from './stoneSurface'
import { unitShapes } from './woodStones'

const WALL = wallLayout()
const LAMP_AT: [number, number, number] = [SITE.x, GROUND + LAMP_Y, SITE.z]
const FOOT_AT: [number, number, number] = [SITE.x, GROUND, SITE.z]
const NOTHING = () => null
/** How far from the tower's foot the tower, the hut and their shadows go */
const SHADOW_REACH = 30

/** What stands up and throws a shadow, and what only lies on the ground: shadows cost every triangle twice */
const buildings = (rocks: THREE.BufferGeometry[]): THREE.BufferGeometry => weather(mergeKinds([...towerParts(), ...hutParts(), ...doorParts(), ...hornParts(), ...poleParts(rocks)]))
const ground = (rocks: THREE.BufferGeometry[]): THREE.BufferGeometry =>
  weather(mergeKinds([...stones(rocks, WALL.laid), ...WALL.snow, ...strewnParts(rocks), ...rimParts(rocks), ...mooringParts(), ...driftParts()]))

/** Dark wrack where the sea washes the rocks of the shore, a hand or two up from the water */
const TIDE = { y: SEA_LEVEL - GROUND - 0.1, reach: 0.75, tint: [0.035, 0.03, 0.012] as [number, number, number], rough: 0.3 }

/** Solids for tower, hut, wall, horn and pole, in the world's own coordinates */
function useBlocks() {
  const solids = useMemo<Solid[]>(() => {
    const at = (x: number, z: number) => toWorld(x, z)
    const [hx, hz] = at(HUT_SOLID.x, HUT_SOLID.z)
    const [fx, fz] = at(HORN.x, HORN.z)
    return [{ x: SITE.x, z: SITE.z, r: 2.1 }, { x: hx, z: hz, w: HUT_SOLID.w, d: HUT_SOLID.d, turn: YAW }, { x: fx, z: fz, r: 0.9 }, ...WALL.solids]
  }, [])
  const decks = useMemo<Deck[]>(
    () => STEPS.map((s) => ({ ...(([x, z]) => ({ x, z }))(toWorld(s.x, s.z)), w: s.w, d: s.d, turn: YAW, top: GROUND + s.top })),
    []
  )
  useSolids(solids)
  useDecks(decks)
}

/** The lamp in the lantern, swelling as each beam comes round, and the keeper's window */
function useLights() {
  const lantern = useMemo<Lamp>(() => ({ at: [LAMP_AT[0], LAMP_AT[1] + 0.4, LAMP_AT[2]], color: '#fff0d6', intensity: 22, distance: 40, level: () => lightState.level }), [])
  const window = useMemo<Lamp>(() => {
    const [x, z] = toWorld(WINDOW_AT[0], WINDOW_AT[2])
    return { at: [x, GROUND + WINDOW_AT[1], z], color: '#ff9c48', intensity: 9, distance: 12, level: () => 0.92 + 0.08 * Math.sin(performance.now() * 0.0031) * Math.sin(performance.now() * 0.0113) }
  }, [])
  useLamp(lantern)
  useLamp(window)
}

const DOOR: Touch = { label: 'Door · climb to the gallery', fx: 'squeak', act: () => sitDown(...gallerySeat()) }
let lastHorn = 0
const HORN_TOUCH: Touch = {
  label: 'Foghorn · sound it',
  motion: 'shake',
  act: () => {
    const now = performance.now()
    if (!sceneStore.getState().sound || now - lastHorn < 6000) return
    lastHorn = now
    playHorn()
  },
}

const [DOOR_BOX, SWITCH_BOX, HORN_BOX]: [number, number, number][] = [[1.3, 2.4, 0.8], [0.5, 0.6, 0.4], [1.8, 2.0, 2.4]]

/** A proper lighthouse on its headland, turning its two beams over the fjord and the snow */
export function Lighthouse() {
  const scans = useScans()
  const { scene: rocks } = useCreature('rocks')
  const standing = useMemo(() => buildings(unitShapes(rocks)), [rocks])
  const lying = useMemo(() => ground(unitShapes(rocks)), [rocks])
  const lensGeometry = useMemo(() => mergeParts(lensParts()), [])
  const volume = useMemo(() => volumeGeometry(), [])
  const flag = useMemo(() => flagGeometry(), [])
  const mats = useMemo(
    () => ({
      stone: stoneLook({ scans, rocks: rockPictures(rocks), line: TIDE, key: 'lighthouse' }),
      lens: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      volume: volumeMaterial(),
      flag: flagMaterial(),
    }),
    [scans, rocks]
  )
  const [on, setOn] = useState(true)
  const switchTouch = useMemo<Touch>(
    () => ({ label: on ? 'Light switch · put the beam out' : 'Light switch · light the beam', fx: 'click', act: () => { lightState.on = !lightState.on; setOn(lightState.on) } }),
    [on]
  )
  useBlocks()
  const shade = useNearShadow<THREE.Mesh>(SITE.x, SITE.z, SHADOW_REACH)
  useLights()
  useEffect(() => {
    lightState.on = true
    lightState.power = 1
  }, [])

  const { lens, volume: volumeRef } = useRig()

  return (
    <>
      <group position={[SITE.x, GROUND, SITE.z]} rotation={[0, YAW, 0]}>
        <mesh ref={shade} geometry={standing} material={mats.stone} castShadow receiveShadow />
        <mesh geometry={lying} material={mats.stone} receiveShadow />
        <mesh geometry={flag} material={mats.flag} position={FLAG_AT} rotation={[0, 0.5, 0]} raycast={NOTHING} />
        <Touchable touch={DOOR} at={DOOR_AT} size={DOOR_BOX} />
        <Touchable touch={switchTouch} at={SWITCH_AT} size={SWITCH_BOX} />
        <Touchable touch={HORN_TOUCH} at={[HORN.x, 1.3, HORN.z]} size={HORN_BOX} />
      </group>
      <mesh ref={lens} geometry={lensGeometry} material={mats.lens} position={FOOT_AT} raycast={NOTHING} />
      <mesh ref={volumeRef} geometry={volume} material={mats.volume} position={LAMP_AT} raycast={NOTHING} renderOrder={3} />
    </>
  )
}

