'use client'

import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sceneStore, useSceneStore } from '../sceneStore'
import { WIDE_NOISE } from '../skyShaders'
import { floorAt } from './colliders'
import { glowAt } from './huntRules'
import { huntNews } from './huntNews'
import { iceSings } from './huntSound'
import { HIDDEN_LIGHTS, huntCalls, huntSigns, nearestLight, release, type HiddenLight } from './lightHunt'
import { foxGoal } from './places/foxGoal'
import { Cycle } from './places/geyserCycle'
import { huntSky } from './skyStep'
import { useTarget, type Target } from './targets'
import { groundAt } from './terrain'
import { newMemory, stepWisp, type Memory, type Moment, type Point } from './wispRules'
import { worldUniforms } from './worldUniforms'

/** Seconds it takes to fly home */
const FLIGHT = 3.4
/** Seconds the lights stand as pillars after the church bell tolls */
const CALLED = 12
/** The walker's eyes over the ground (see `arena.ts`), and how much higher they are in a jump */
const EYE = 1.62
const LIFT = 0.18

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // Turns about its upright axis only, like a curtain
    vec3 origin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 to = normalize(vec3(cameraPosition.x - origin.x, 0.0, cameraPosition.z - origin.z));
    vec3 side = vec3(to.z, 0.0, -to.x);
    vec3 scale = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(origin + side * position.x * scale.x + vec3(0.0, position.y * scale.y, 0.0), 1.0);
  }
`
/** A scrap of aurora: a bright heart, and folds of light standing over it */
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform float uLevel;
  varying vec2 vUv;
  ${WIDE_NOISE}
  void main() {
    vec2 p = vUv - vec2(0.5, 0.3);
    float t = uTime * 0.6 + uSeed * 11.0;
    float heart = exp(-dot(p, p) * 260.0) * 2.4 + exp(-dot(p, p) * 42.0) * 0.55;
    float up = clamp(p.y / 0.66, 0.0, 1.0);
    float fold = p.x + (noise(vec2(p.y * 5.0 - t * 1.4, uSeed * 9.0)) - 0.5) * 0.34 * (0.25 + up);
    float curtain = exp(-fold * fold * mix(900.0, 130.0, up)) * smoothstep(-0.03, 0.04, p.y) * pow(1.0 - up, 1.5);
    float rays = 0.55 + 0.45 * noise(vec2(p.x * 40.0, t * 2.0));
    vec3 col = mix(vec3(0.15, 1.0, 0.45), vec3(0.72, 0.25, 1.0), smoothstep(0.1, 0.8, up + noise(vec2(t, uSeed)) * 0.2));
    vec3 light = vec3(0.75, 1.0, 0.85) * heart + col * curtain * rays * 1.5;
    float edge = smoothstep(0.5, 0.3, abs(vUv.x - 0.5)) * smoothstep(1.0, 0.85, vUv.y) * smoothstep(0.0, 0.1, vUv.y);
    gl_FragColor = vec4(light * edge * uLevel, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
const SHEET = new THREE.PlaneGeometry(1.5, 2.4).translate(0, 0.48, 0)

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

/** A snowball that hits a light up in a tree brings it home; one on the ice over a frozen-in light cracks it (once home, `at` is put far underground) */
function useKnockDown(light: HiddenLight, at: THREE.Vector3) {
  const target = useMemo<Target>(
    () => ({
      at,
      r: HIT_R[light.challenge] ?? 0,
      assist: light.challenge in HIT_R,
      hit: () => (light.challenge === 'ice' ? void knocks.set(light.id, (knocks.get(light.id) ?? 0) + 1) : release(light.id)),
    }),
    [at, light]
  )
  useTarget(target)
}

/** Whether a light is out in the open doing its challenge, so it shows from anywhere: riding, coming down, rising */
const busy = (light: HiddenLight, memory: Memory) => memory.rideFrom !== null || memory.descent > 0 || memory.rise > 0 || (light.challenge === 'stars' && memory.descent <= 0)

/** Says so when the ice over the frozen-in light cracks, and keeps the HUD's hint up to date */
function useIceNews(light: HiddenLight, memory: React.RefObject<Memory>) {
  const heard = useRef(0)
  useFrame(() => {
    if (light.challenge !== 'ice') return
    const cracks = memory.current.cracks
    huntSigns.cracks = cracks
    if (cracks === heard.current) return
    heard.current = cracks
    if (cracks > 0 && sceneStore.getState().sound) iceSings()
  })
}

/** Size and brightness of a light this frame: `k` is how far home it has flown (0 still here), `tall` the bell's pillar */
function dress(sheet: THREE.Mesh, light: HiddenLight, memory: Memory, k: number, t: number, tall: number) {
  const waiting = k === 0
  // Up among the stars it is a small bright point until it is called down; under the ice, a streak of glow in it
  const small = waiting && light.challenge === 'stars' && memory.descent <= 0 ? 0.8 : 1
  const frozen = waiting && light.challenge === 'ice' && memory.rise <= 0 && tall <= 0
  const far = Math.hypot(sheet.position.x - moment.eye.x, sheet.position.z - moment.eye.z)
  const shown = !waiting || busy(light, memory) ? 1 : glowAt(far, light.reveal, t, tall)
  sheet.visible = shown > 0.01
  sheet.scale.set((1 + k * 5 + tall * 2.5) * small * (frozen ? 1.9 : 1), frozen ? 0.16 + 0.04 * memory.cracks : (1 + k * 5 + tall * 16) * small * (waiting && !tall ? (light.squat ?? 1) : 1), 1)
  const level = (0.85 + 0.15 * Math.sin(t * 2.3)) * (1 + Math.sin(Math.min(1, k * 4) * Math.PI) * 2 + tall * 3)
  ;(sheet.material as THREE.ShaderMaterial).uniforms.uLevel.value = level * shown * (frozen ? 0.8 + 0.25 * memory.cracks : 1)
}

function Wisp({ light, index }: { light: HiddenLight; index: number }) {
  const found = useSceneStore((s) => s.lights.includes(light.id))
  const sheet = useRef<THREE.Mesh>(null)
  // Ones found on an earlier visit are already home
  const flown = useRef(found ? FLIGHT : 0)
  const memory = useRef(newMemory())
  const spot = useMemo(() => ({ rest: { x: light.x, y: groundAt(light.x, light.z) + light.up, z: light.z } as Point, now: { x: 0, y: 0, z: 0 } as Point, from: new THREE.Vector3(light.x, 0, light.z) }), [light])
  const at = useMemo(() => new THREE.Vector3(0, -999, 0), [])
  useKnockDown(light, at)
  useIceNews(light, memory)
  const material = useMemo(
    () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uTime: worldUniforms.uTime, uSeed: { value: index * 0.37 }, uLevel: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    [index]
  )
  useFrame(({ clock }, delta) => {
    if (!sheet.current) return
    // Started over: back where it fell, with nothing it had been through remembered
    if (!found && flown.current > 0) memory.current = newMemory()
    if (!found) flown.current = 0
    else flown.current = Math.min(FLIGHT, flown.current + delta)
    const k = flown.current / FLIGHT
    if (k >= 1) {
      sheet.current.visible = false
      at.set(0, -999, 0)
      return
    }
    const t = clock.elapsedTime + index * 2.1
    memory.current.cracks += knocks.get(light.id) ?? 0
    knocks.delete(light.id)
    if (!found && sceneStore.getState().walk && stepWisp(light, spot.rest, moment, memory.current, spot.now)) release(light.id)
    if (!found) spot.from.set(spot.now.x, spot.now.y, spot.now.z)
    // Going home, it spirals up faster and faster; frozen in, it does not bob
    const turn = k * k * 14
    const from = spot.from
    const bob = light.challenge === 'ice' && memory.current.rise <= 0 && k === 0 ? 0 : 1
    sheet.current.position.set(from.x + (Math.sin(t * 0.5) * 0.25 + Math.sin(turn) * k * 4) * bob, from.y + Math.sin(t * 0.9) * 0.12 * bob + k * k * k * 70, from.z + (Math.cos(t * 0.37) * 0.25 + Math.cos(turn) * k * 4) * bob)
    at.copy(sheet.current.position).y += 0.2
    dress(sheet.current, light, memory.current, k, t, found ? 0 : pillar(performance.now() / 1000 - huntCalls.bell))
  })
  return <mesh ref={sheet} geometry={SHEET} material={material} frustumCulled={false} raycast={() => null} />
}

/** Writes this frame's `moment`, and keeps the geyser's own clock in step with the one that draws it */
function useMoment() {
  const geyser = useMemo(() => new Cycle(), [])
  const air = useRef(false)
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
    huntSigns.geyserIn = geyser.next.at - t
    // Feet back on the ground after a jump (not on the sledge, and not a walker put down somewhere new)
    const up = camera.position.y - floorAt(camera.position.x, camera.position.z) - EYE > LIFT
    moment.landed = air.current && !up && !moment.sledging
    air.current = up && !moment.sledging
    moment.dt = Math.min(delta, 0.1)
  }, -1)
}

const GAZE = new THREE.Euler(0, 0, 0, 'YXZ')
/** Seconds the head is turned up at the sky when the last light goes home */
const TILT = 3.5

/** The aurora grows with every light home; and when the last goes home, the head turns up to see the storm */
function useSkyAnswers() {
  const ending = useRef({ was: false, left: 0 })
  useFrame(({ camera }, delta) => {
    const { lights } = sceneStore.getState()
    huntSky.home = THREE.MathUtils.damp(huntSky.home, lights.length / HIDDEN_LIGHTS.length, 0.6, delta)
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
  const found = useSceneStore((s) => s.lights)
  const wait = useRef(0)
  useMoment()
  useSkyAnswers()
  useFrame(({ camera }, delta) => {
    wait.current -= delta
    if (wait.current > 0) return
    wait.current = 1
    // The fox knows where they are
    foxGoal.target = nearestLight(camera.position.x, camera.position.z, found)
  })
  return HIDDEN_LIGHTS.map((light, i) => <Wisp key={light.id} light={light} index={i} />)
}
