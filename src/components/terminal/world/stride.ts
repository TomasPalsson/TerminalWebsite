import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { playFx } from '../../../utils/roomFx'
import { sceneStore, type Place } from '../sceneStore'
import { clampToRoom, type Moves } from '../WalkControls'
import type React from 'react'
import { arenaOf } from './arena'
import { seat } from './seat'
import { walkPad } from './walkPad'
import { jumpWish, steering } from './wishes'

const SPRINT = 1.9
const GRAVITY = 11
const JUMP = 3.9
/** Seconds a jump asked for in the air is kept, to go off the moment the feet are down again: longer than a jump lasts */
const BUFFER = 0.8
/** Coming down faster than this, metres a second, is landing from a jump (or a fall), not a step down a bump */
const THUD = 2.5
/** Metres walked between footfalls */
const STRIDE = 0.78

type Foot = { x: number; z: number; yaw: number; left: boolean }
const listeners = new Set<(foot: Foot) => void>()
/** Told about every footfall outdoors: prints, and whoever follows them */
export const onFootfall = (listener: (foot: Foot) => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Counts every landing from a jump on foot, for whoever has to know (the light frozen in the lake's ice) */
export const landings = { count: 0 }

/** `last`: where the eyes were at the end of the last frame; `queued`: seconds a jump asked for in the air still waits */
type Gait = { velocity: THREE.Vector3; rise: number; feet: number; walked: number; left: boolean; bob: number; last: THREE.Vector3; queued: number }
/** Further than this in one frame, in metres, is no step but being put down somewhere else */
const BEAMED = 4
const FORWARD = new THREE.Vector3()
const RIGHT = new THREE.Vector3()
const WANT = new THREE.Vector3()
const BEFORE = new THREE.Vector3()

/** Which way, and how fast, the keys or the thumb ask to go */
function wanted(camera: THREE.Camera, m: Moves, speed: number): THREE.Vector3 {
  camera.getWorldDirection(FORWARD)
  FORWARD.y = 0
  FORWARD.normalize()
  RIGHT.crossVectors(FORWARD, camera.up)
  const ahead = Number(m.forward) - Number(m.back) - walkPad.y
  const aside = Number(m.right) - Number(m.left) + walkPad.x
  WANT.set(0, 0, 0).addScaledVector(FORWARD, ahead).addScaledVector(RIGHT, aside)
  return WANT.clampLength(0, 1).multiplyScalar(speed * (m.sprint ? SPRINT : 1))
}

/** Feet: ground underfoot, jumping, and a step every so often */
function land(gait: Gait, floor: number, delta: number) {
  const falling = gait.feet > floor + 0.02 || gait.rise > 0
  if (falling) {
    gait.rise -= GRAVITY * delta
    gait.feet = Math.max(floor, gait.feet + gait.rise * delta)
    if (gait.feet !== floor) return true
    if (gait.rise < -THUD) landings.count += 1
    gait.rise = 0
    return true
  }
  // Uphill is smoothed, so rough ground does not shake the view
  gait.feet = THREE.MathUtils.damp(gait.feet, floor, 16, delta)
  return false
}

function step(gait: Gait, at: THREE.Vector3, place: Place) {
  gait.walked = 0
  gait.left = !gait.left
  if (place !== 'world') return
  const yaw = Math.atan2(gait.velocity.x, gait.velocity.z)
  listeners.forEach((listener) => listener({ x: at.x, z: at.z, yaw, left: gait.left }))
  if (sceneStore.getState().sound) playFx('crunchSnow')
}

/** Moves the camera on foot */
export function useStride(walk: boolean, place: Place, movesRef: React.RefObject<Moves>) {
  const gait = useRef<Gait>({ velocity: new THREE.Vector3(), rise: 0, feet: NaN, walked: 0, left: false, bob: 0, last: new THREE.Vector3(), queued: 0 })
  useEffect(() => {
    gait.current.velocity.set(0, 0, 0)
    gait.current.feet = NaN
    seat.eye = null
  }, [walk, place])

  useFrame(({ camera }, frame) => {
    const { sledging, travelling } = sceneStore.getState()
    const keys = movesRef.current
    steering.turn = THREE.MathUtils.clamp(Number(keys.right) - Number(keys.left) + walkPad.x, -1, 1)
    steering.brake = keys.back || walkPad.y > 0.6
    // Stepping off the sledge, the feet start from where it stopped
    if (sledging) gait.current.feet = NaN
    if (!walk || sledging || travelling) return void (jumpWish.asked = false)
    const arena = arenaOf(place, clampToRoom)
    if (seat.eye) {
      const m = movesRef.current
      const rising = m.forward || m.back || m.left || m.right || m.jump || jumpWish.asked || Math.hypot(walkPad.x, walkPad.y) > 0.4
      if (!rising) return void camera.position.lerp(seat.eye, 1 - Math.exp(-5 * Math.min(frame, 0.05)))
      seat.eye = null
    }
    const g = gait.current
    const delta = Math.min(frame, 0.05)
    // Put down somewhere else in one frame (a test, a pull-up): stand there at once rather than fall or climb to it
    if (Math.hypot(camera.position.x - g.last.x, camera.position.z - g.last.z) > BEAMED) g.feet = NaN
    if (Number.isNaN(g.feet)) g.feet = arena.floor(camera.position.x, camera.position.z)
    BEFORE.copy(camera.position)
    g.velocity.lerp(wanted(camera, movesRef.current, arena.speed), 1 - Math.exp(-arena.grip(camera.position.x, camera.position.z) * delta))
    camera.position.addScaledVector(g.velocity, delta)
    arena.clamp(camera.position, BEFORE)
    const moved = Math.hypot(camera.position.x - BEFORE.x, camera.position.z - BEFORE.z)

    const floor = arena.floor(camera.position.x, camera.position.z)
    // A jump asked for while still in the air goes off as soon as the feet are down
    if (movesRef.current.jump || jumpWish.asked) g.queued = BUFFER
    movesRef.current.jump = jumpWish.asked = false
    if (g.queued > 0 && g.feet < floor + 0.1) {
      // Off again a hand's breadth before touching down: that was a landing all the same
      if (g.rise < -THUD) landings.count += 1
      g.rise = JUMP
      g.queued = 0
    }
    g.queued = Math.max(0, g.queued - delta)
    const airborne = land(g, floor, delta)
    if (!airborne) g.walked += moved
    if (g.walked > STRIDE * (movesRef.current.sprint ? 1.35 : 1)) step(g, camera.position, place)
    // A nod with every step, gone when standing still
    g.bob = THREE.MathUtils.damp(g.bob, airborne ? 0 : Math.min(1, g.velocity.length() / arena.speed), 8, delta)
    camera.position.y = g.feet + arena.eye + Math.sin((g.walked / STRIDE) * Math.PI) * 0.028 * g.bob
    g.last.copy(camera.position)
  })
}
