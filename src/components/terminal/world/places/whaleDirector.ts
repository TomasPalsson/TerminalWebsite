import * as THREE from 'three'
import { SEA_LEVEL, groundAt } from '../terrain'
import { makeDucks, stepDuck, type Duck } from './whaleDucks'
import type { Foam } from './whaleFoam'
import { playBlow, playBoom, playSong } from './whaleSound'
import { BLOW, CASCADE, SPLASH, STREAM, type Spray } from './whaleSpray'
import { WhaleSchedule, type WhaleEvent } from './whaleSchedule'

/** What is alive now: the schedule, the ducks and a call that came before either existed. Swapped for fresh ones on every mount. */
export const session: { whale: WhaleSchedule; ducks: Duck[]; called: boolean } = { whale: new WhaleSchedule(), ducks: [], called: false }

export function startSession(seed: number) {
  session.whale = new WhaleSchedule(seed)
  session.ducks = makeDucks(seed)
  if (session.called) session.whale.call()
  session.called = false
}

/** Ask the whale to come up and show itself: it answers with a breach within a few seconds */
export function callWhale() {
  session.called = true
  session.whale.call()
}

const frustum = new THREE.Frustum()
const matrix = new THREE.Matrix4()
const ball = new THREE.Sphere(new THREE.Vector3(), 18)
const probe = new THREE.Vector3()
let seen = false
let since = 1

/** The cabin and the ground between, as far as they hide the water */
function lineClear(from: THREE.Vector3, to: THREE.Vector3): boolean {
  const steps = 12
  for (let i = 1; i < steps; i++) {
    probe.lerpVectors(from, to, i / steps)
    if (groundAt(probe.x, probe.z) > probe.y - 0.2) return false
    // The cabin: about 5 m across and 4 m above the sea
    if (Math.hypot(probe.x, probe.z - 2.2) < 5.2 && probe.y < 4) return false
  }
  return true
}

/** Whether the visitor could be looking at the fjord where the whale is; looked up a few times a second */
export function seesWater(camera: THREE.Camera, x: number, z: number, dt: number): boolean {
  since += dt
  if (since < 0.2) return seen
  since = 0
  matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  frustum.setFromProjectionMatrix(matrix)
  ball.center.set(x, SEA_LEVEL, z)
  seen = frustum.intersectsSphere(ball) && camera.position.distanceTo(ball.center) < 180 && lineClear(camera.position, ball.center)
  return seen
}

const at = (e: WhaleEvent): [number, number, number] => [e.x, SEA_LEVEL + e.y, e.z]

/** Turns what the whale just did into mist, foam and sound */
export function react(e: WhaleEvent, spray: Spray, foam: Foam, from: THREE.Vector3) {
  const [x, y, z] = at(e)
  const distance = from.distanceTo(probe.set(x, y, z))
  switch (e.kind) {
    case 'blow':
      spray.burst(BLOW, [x, y, z], e.yaw, 1, 2)
      foam.ring(x, z, 3.2, 0.22)
      playBlow(distance)
      break
    case 'exit':
      spray.burst(SPLASH, [x, SEA_LEVEL + 0.2, z], e.yaw, 0.5, 2)
      foam.ring(x, z, 9, 0.6, 0, 0.6)
      break
    case 'apex':
      spray.burst(CASCADE, [x, y, z], e.yaw, 1, 2)
      break
    case 'splash':
      spray.burst(SPLASH, [x, SEA_LEVEL + 0.2, z], e.yaw, 1.3, 5)
      for (const [reach, strength, delay, fill] of [[10, 0.9, 0.1, 1], [26, 0.95, 0, 1], [17, 0.8, 0.3, 0.6], [38, 0.6, 0.8, 0]]) foam.ring(x, z, reach, strength, delay, fill)
      playBoom(distance)
      break
    case 'tailUp':
      spray.burst(STREAM, [x, y, z], e.yaw, 1, 3)
      break
    case 'tailIn':
      spray.burst(SPLASH, [x, SEA_LEVEL + 0.1, z], e.yaw, 0.5, 2)
      foam.ring(x, z, 12, 0.7, 0, 0.6)
      playBoom(distance + 30, 0.35)
      break
    case 'song':
      playSong(Math.floor(e.x * 7 + e.z * 3 + 1), distance)
      break
  }
}

/** Gives every event to react() and clears the list */
export function drain(whale: WhaleSchedule, spray: Spray, foam: Foam, from: THREE.Vector3) {
  for (const e of whale.events) react(e, spray, foam, from)
  whale.events.length = 0
}

/** Moves the ducks along and splashes for the ones that dive or come up; returns nothing, the caller reads session.ducks */
export function paddle(dt: number, eye: THREE.Vector3, spray: Spray, foam: Foam, shown = session.ducks.length) {
  for (let i = 0; i < session.ducks.length; i++) {
    const d = session.ducks[i]
    const did = stepDuck(d, dt, eye)
    // One that is not drawn (a device that is spared some of them) leaves no ring either
    if (!did || i >= shown) continue
    foam.ring(d.x, d.z, did === 'dive' ? 1.7 : 1.3, 0.5)
    spray.burst(SPLASH, [d.x, SEA_LEVEL + 0.05, d.z], 0, 0.1, 1)
  }
}
