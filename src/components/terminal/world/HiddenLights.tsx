'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore, useSceneStore } from '../sceneStore'
import { CatchFx } from './CatchFx'
import { catchFx } from './catchFx'
import { glowAt } from './huntRules'
import { huntNews } from './huntNews'
import { noteDone, useNotesListening } from './huntNotesLive'
import { iceBreaks, iceSings } from './huntSound'
import { clearMarks, iceMarks, markCrack } from './iceCrack'
import { IceCracks } from './IceCracks'
import { HIDDEN_LIGHTS, currentLights, huntCalls, huntSigns, nearMiss, nearestLight, release, type HiddenLight } from './lightHunt'
import { useHuntPeek } from './huntPeek'
import { foxGoal } from './places/foxGoal'
import { Cycle, hurryGeyser } from './places/geyserCycle'
import { SITE as GEYSER } from './places/geyserLayout'
import { huntSky } from './skyStep'
import { landings } from './stride'
import { useTarget, type Target } from './targets'
import { groundAt } from './terrain'
import { CRACKS, WITNESS, homeward, newMemory, stepWisp, type Memory, type Moment, type Point } from './wispRules'
import { SHEET, wispMaterial } from './wispLook'
import { worldUniforms } from './worldUniforms'

/** Seconds it takes to fly home: slow enough to follow it all the way up */
const FLIGHT = 5.5
/** Seconds the lights stand as pillars after the church bell tolls */
const CALLED = 12
/** What every light needs to know this frame, written once by `HiddenLights` before they are moved */
const moment: Moment = { eye: { x: 0, y: 0, z: 0 }, ahead: { x: 0, z: -1 }, sledging: false, telescope: Infinity, erupted: false, landed: false, dt: 0 }
const AHEAD = new THREE.Vector3()

/** How tall a light stands after the bell, 0 … 1: up in a second, held, down over the last three */
function pillar(since: number): number {
  if (since < 0 || since > CALLED) return 0
  return Math.min(1, since, (CALLED - since) / 3)
}

/** Snowballs that have hit the ice over a frozen-in light and not yet been counted as cracks, by the light's id */
const knocks = new Map<string, number>()

/** How near a snowball has to come to count: the light up in a tree, and the ice over the frozen-in one */
const HIT_R: Partial<Record<HiddenLight['challenge'], number>> = { snowball: 1.3, ice: 1.7 }
/** How near one that does not count has to come to be a narrow miss, which the hint answers with "closer" */
const WIDE_R: Partial<Record<HiddenLight['challenge'], number>> = { snowball: 4, ice: 6 }

/** A snowball that hits a light up in a tree brings it home; one on the ice over a frozen-in light cracks it; one that nearly does is told (once home, `at` is put far underground) */
function useKnockDown(light: HiddenLight, at: THREE.Vector3) {
  const target = useMemo<Target>(
    () => ({
      at,
      r: HIT_R[light.challenge] ?? 0,
      assist: light.challenge in HIT_R,
      hit: () => (light.challenge === 'ice' ? void knocks.set(light.id, (knocks.get(light.id) ?? 0) + 1) : release(light.id)),
      near: WIDE_R[light.challenge],
      missed: () => nearMiss(light.id, 'throw'),
    }),
    [at, light]
  )
  useTarget(target)
}

/** Whether a light is out in the open doing its challenge, so it shows from anywhere: riding, coming down, rising */
const busy = (light: HiddenLight, memory: Memory) => memory.rideFrom !== null || memory.descent > 0 || memory.rise > 0 || (light.challenge === 'stars' && memory.descent <= 0)

/** Marks every crack in the ice over the frozen-in light where the blow came from, says so, and keeps the HUD's hint up to date (near misses too) */
function useIceNews(light: HiddenLight, memory: React.RefObject<Memory>) {
  const heard = useRef(0)
  const misses = useRef(0)
  useFrame(() => {
    if (light.challenge !== 'ice') return
    const cracks = memory.current.cracks
    huntSigns.cracks = cracks
    // A jump that landed near but not near enough: the hint asks for closer
    if (memory.current.misses > misses.current) nearMiss(light.id, 'jump')
    misses.current = memory.current.misses
    if (cracks === heard.current) return
    // Started over: the ice is whole again
    if (cracks < heard.current) clearMarks(iceMarks)
    const now = worldUniforms.uTime.value
    for (let n = heard.current; n < Math.min(cracks, CRACKS); n++) markCrack(iceMarks, light, moment.eye, now)
    if (cracks >= CRACKS && heard.current < CRACKS) iceMarks.broke = now
    const sound = cracks > heard.current && sceneStore.getState().sound
    if (sound) (cracks >= CRACKS && heard.current < CRACKS ? iceBreaks : iceSings)()
    heard.current = cracks
  })
}

/** Size and brightness of a light this frame: `k` is how far home it has flown (0 still here), `tall` the bell's pillar */
function dress(sheet: THREE.Mesh, light: HiddenLight, memory: Memory, k: number, t: number, tall: number) {
  const waiting = k === 0
  // Up among the stars it is a small bright point until it is called down; under the ice, a streak of glow in it
  const small = waiting && light.challenge === 'stars' && memory.descent <= 0 ? 0.8 : 1
  // Frozen in, it is the glow under the ice (IceCracks) until the bell stands it up or it rises out
  const frozen = waiting && light.challenge === 'ice' && memory.rise <= 0
  const dx = sheet.position.x - moment.eye.x
  const dz = sheet.position.z - moment.eye.z
  const far = Math.hypot(dx, dz)
  const facing = far > 0.01 ? (dx * moment.ahead.x + dz * moment.ahead.z) / far : 1
  const shown = !waiting || busy(light, memory) ? 1 : glowAt(far, light.reveal, t, tall, facing)
  sheet.visible = shown > 0.01 && !(frozen && tall <= 0)
  const grown = 1 + k * 3
  sheet.scale.set((grown + tall * 2.5) * small, (grown + tall * 16) * small * (waiting && !tall ? (light.squat ?? 1) : 1), 1)
  // A flash as it is caught, and fading into the sky at the end of the way home
  const level = (0.85 + 0.15 * Math.sin(t * 2.3)) * (1 + Math.sin(Math.min(1, k * 4) * Math.PI) * 2 + tall * 3) * (1 - THREE.MathUtils.smoothstep(k, 0.8, 1))
  ;(sheet.material as THREE.ShaderMaterial).uniforms.uLevel.value = level * shown
}

/** A light that has just been caught: the ring opens where it was, and it will fly off the way the walker looks */
function caughtAt(sheet: THREE.Mesh, dir: { x: number; z: number }, now: number) {
  dir.x = moment.ahead.x
  dir.z = moment.ahead.z
  catchFx.at = now
  catchFx.x = sheet.position.x
  catchFx.y = sheet.position.y
  catchFx.z = sheet.position.z
}

/** Where a light hangs this frame: bobbing gently where it waits, or on its way home with sparks behind it (only a flying one tells the sparks) */
function hang(sheet: THREE.Mesh, where: Point, t: number, still: boolean, flying: boolean) {
  const bob = still ? 0 : 1
  sheet.position.set(where.x + Math.sin(t * 0.5) * 0.25 * bob, where.y + Math.sin(t * 0.9) * 0.12 * bob, where.z + Math.cos(t * 0.37) * 0.25 * bob)
  if (!flying) return
  catchFx.flying = true
  catchFx.fx = sheet.position.x
  catchFx.fy = sheet.position.y
  catchFx.fz = sheet.position.z
}

function Wisp({ light, index }: { light: HiddenLight; index: number }) {
  const found = useSceneStore((s) => s.lights.includes(light.id))
  const sheet = useRef<THREE.Mesh>(null)
  // Ones found on an earlier visit are already home
  const flown = useRef(found ? FLIGHT : 0)
  const flying = useRef(false)
  const memory = useRef(newMemory())
  // Which hiding place `memory` is about: a new hunt hides it elsewhere, and nothing it went through there counts
  const about = useRef(light)
  const spot = useMemo(() => ({ rest: { x: light.x, y: (light.floor ?? groundAt(light.x, light.z)) + light.up, z: light.z } as Point, now: { x: 0, y: 0, z: 0 } as Point, from: { x: light.x, y: 0, z: light.z } as Point, dir: { x: 0, z: -1 } }), [light])
  const at = useMemo(() => new THREE.Vector3(0, -999, 0), [])
  useKnockDown(light, at)
  useIceNews(light, memory)
  const material = useMemo(() => wispMaterial(index * 0.37), [index])
  useFrame(({ clock }, delta) => {
    if (!sheet.current) return
    // Started over: fallen again, with nothing it had been through remembered
    if ((!found && flown.current > 0) || about.current !== light) [memory.current, about.current] = [newMemory(), light]
    if (!found && flying.current) [flying.current, catchFx.flying] = [false, false]
    const caught = found && flown.current === 0
    flown.current = found ? Math.min(FLIGHT, flown.current + delta) : 0
    const k = flown.current / FLIGHT
    if (k >= 1) {
      // Home: a burst where it arrives, and the sky flares with it
      if (flying.current) [flying.current, catchFx.flying, catchFx.home, huntSky.flare] = [false, false, clock.elapsedTime, 1]
      sheet.current.visible = false
      at.set(0, -999, 0)
      return
    }
    const t = clock.elapsedTime + index * 2.1
    memory.current.cracks += knocks.get(light.id) ?? 0
    knocks.delete(light.id)
    if (!found && sceneStore.getState().walk && stepWisp(light, spot.rest, moment, memory.current, spot.now)) release(light.id)
    if (caught) {
      caughtAt(sheet.current, spot.dir, clock.elapsedTime)
      flying.current = true
    }
    if (found) homeward(spot.from, spot.dir, k, spot.now)
    else Object.assign(spot.from, spot.now)
    // Frozen in, it does not bob
    hang(sheet.current, spot.now, t, light.challenge === 'ice' && memory.current.rise <= 0 && k === 0, flying.current)
    at.copy(sheet.current.position).y += 0.2
    dress(sheet.current, light, memory.current, k, t, found ? 0 : pillar(performance.now() / 1000 - huntCalls.bell))
  })
  return <mesh ref={sheet} geometry={SHEET} material={material} frustumCulled={false} raycast={() => null} />
}

/** Seconds somebody has to wait by the geyser's pool, its light still in it, before the next burst is brought on; how near counts as by it, metres; and how soon it then comes, seconds */
const PATIENCE = 20
const BY_POOL = 18
const HURRIED = 12

/** Brings the geyser's next burst on for somebody who has waited by the pool a while, the light still in it */
function useImpatience(geyser: Cycle) {
  const waited = useRef(0)
  useFrame(({ camera }, delta) => {
    const near = Math.hypot(camera.position.x - GEYSER.x, camera.position.z - GEYSER.z) < BY_POOL
    const out = !sceneStore.getState().lights.includes('farm')
    waited.current = near && out ? waited.current + Math.min(delta, 0.1) : 0
    if (waited.current > PATIENCE) hurryGeyser(geyser, worldUniforms.uTime.value + HURRIED)
  })
}

/** Writes this frame's `moment`, and keeps the geyser's own clock in step with the one that draws it */
function useMoment() {
  const geyser = useMemo(() => new Cycle(), [])
  const landed = useRef(landings.count)
  useImpatience(geyser)
  useFrame(({ camera }, delta) => {
    const t = worldUniforms.uTime.value
    const seen = geyser.step(t)
    camera.getWorldDirection(AHEAD)
    const len = Math.hypot(AHEAD.x, AHEAD.z) || 1
    moment.eye.x = camera.position.x
    moment.eye.y = camera.position.y
    moment.eye.z = camera.position.z
    moment.ahead.x = AHEAD.x / len
    moment.ahead.z = AHEAD.z / len
    moment.sledging = sceneStore.getState().sledging
    moment.telescope = performance.now() / 1000 - huntCalls.telescope
    // A burst that has only just begun: the first step after the door catches up on ones long gone
    moment.erupted = seen?.kind === 'burst' && t - seen.burst.at < 3
    if (moment.erupted && Math.hypot(camera.position.x - GEYSER.x, camera.position.z - GEYSER.z) < WITNESS) noteDone('geyser')
    huntSigns.geyserIn = geyser.next.at - t
    // Feet back on the ground after a jump, as the feet themselves count it (not on the sledge): every landing, however few frames it took
    moment.landed = landings.count !== landed.current && !moment.sledging
    landed.current = landings.count
    moment.dt = Math.min(delta, 0.1)
  }, -1)
}

const GAZE = new THREE.Euler(0, 0, 0, 'YXZ')
/** Seconds the sky's flare takes to die down after a light reaches it */
const FLARE = 3

/** Seconds the head is turned up at the sky when the last light goes home */
const TILT = 3.5

/** The aurora grows with every light home; and when the last goes home, the head turns up to see the storm */
function useSkyAnswers() {
  const ending = useRef({ was: false, left: 0 })
  useFrame(({ camera }, delta) => {
    const { lights } = sceneStore.getState()
    huntSky.home = THREE.MathUtils.damp(huntSky.home, lights.length / HIDDEN_LIGHTS.length, 0.6, delta)
    huntSky.flare = Math.max(0, huntSky.flare - delta / FLARE)
    const end = ending.current
    const now = huntNews().ending
    if (now && !end.was) end.left = TILT
    end.was = now
    if (end.left <= 0) return
    end.left -= delta
    GAZE.setFromQuaternion(camera.quaternion, 'YXZ')
    GAZE.x = THREE.MathUtils.damp(GAZE.x, 0.6, 1.6, delta)
    camera.quaternion.setFromEuler(GAZE)
  })
}

/** Twelve pieces of the sky that fell down; walk up to one, or win it, and it goes home */
export function HiddenLights() {
  // Read again whenever the found ones change, which starting over (a new seed) always does
  const found = useSceneStore((s) => s.lights)
  const lights = currentLights()
  const frozen = lights.find((l) => l.challenge === 'ice')
  const wait = useRef(0)
  useHuntPeek()
  useMoment()
  useSkyAnswers()
  useNotesListening()
  useFrame(({ camera }, delta) => {
    wait.current -= delta
    if (wait.current > 0) return
    wait.current = 1
    // The fox knows where they are
    foxGoal.target = nearestLight(camera.position.x, camera.position.z, found)
  })
  return (
    <>
      {lights.map((light, i) => (
        <Wisp key={light.id} light={light} index={i} />
      ))}
      {frozen && <IceCracks x={frozen.x} z={frozen.z} reveal={frozen.reveal} home={found.includes(frozen.id)} />}
      <CatchFx />
    </>
  )
}
