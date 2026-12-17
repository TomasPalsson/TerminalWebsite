import * as THREE from 'three'
import { mergeParts, rod, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { SEA_LEVEL, groundAt, shoreAt } from '../terrain'

/** Closer than this and an eider dives */
export const DIVE_RADIUS = 9

export type DuckState = 'float' | 'dive' | 'under' | 'rise'
export type Duck = {
  x: number
  z: number
  yaw: number
  state: DuckState
  /** Seconds in this state */
  t: number
  /** 0 afloat … 1 gone under */
  depth: number
  wait: number
  home: [number, number]
  drift: number
}

const DIVE_TIME = 0.9
const RISE_TIME = 0.6
const ss = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** A water point a few metres off the beach at x, deep enough to float in */
function waterAt(x: number, reach: number): number {
  let z = shoreAt(x) - 2.5 - reach
  while (groundAt(x, z) > SEA_LEVEL - 0.6 && z > shoreAt(x) - 30) z -= 1
  return z
}

export function makeDucks(seed = 5, xs: number[] = [-13, -10.5, -8.5, -5.5, 17, 20.5]): Duck[] {
  const random = seededRandom(seed)
  return xs.map((x) => {
    const z = waterAt(x, random() * 4)
    return { x, z, yaw: random() * 6.28, state: 'float', t: random() * 5, depth: 0, wait: 0, home: [x, z], drift: random() * 6.28 }
  })
}

/** Keeps a duck in the water close to where it lives */
function swim(d: Duck, dt: number, speed: number, yaw: number) {
  d.yaw += Math.atan2(Math.sin(yaw - d.yaw), Math.cos(yaw - d.yaw)) * Math.min(1, dt * 2)
  d.x += Math.sin(d.yaw) * speed * dt
  d.z += Math.cos(d.yaw) * speed * dt
  d.z = Math.min(d.z, waterAt(d.x, 0.5))
  const [hx, hz] = d.home
  const away = Math.hypot(d.x - hx, d.z - hz)
  if (away > 16) {
    d.x += (hx - d.x) * dt * 0.2
    d.z += (hz - d.z) * dt * 0.2
  }
}

/** One step of an eider's day: bobbing about, diving when somebody comes near, coming up again further off. Says what it just did. */
export function stepDuck(d: Duck, dt: number, eye: { x: number; z: number }): 'dive' | 'rise' | null {
  const near = Math.hypot(eye.x - d.x, eye.z - d.z)
  d.t += dt
  d.drift += dt * 0.15
  if (d.state === 'float') {
    d.depth = 0
    const [hx, hz] = d.home
    const homeward = Math.atan2(hx - d.x, hz - d.z)
    swim(d, dt, 0.12, Math.hypot(hx - d.x, hz - d.z) > 5 ? homeward : d.yaw + Math.sin(d.drift) * 0.6)
    if (near < DIVE_RADIUS) return start(d, 'dive', 0)
  } else if (d.state === 'dive') {
    d.depth = ss(0, DIVE_TIME, d.t)
    if (d.t >= DIVE_TIME) return start(d, 'under', 5 + (Math.abs(d.home[0]) % 3))
  } else if (d.state === 'under') {
    d.depth = 1
    swim(d, dt, 1.4, Math.atan2(d.x - eye.x, d.z - eye.z))
    if (d.t >= d.wait && near > DIVE_RADIUS * 0.8) return start(d, 'rise', 0)
  } else {
    d.depth = 1 - ss(0, RISE_TIME, d.t)
    if (d.t >= RISE_TIME) start(d, 'float', 0)
  }
  return null
}

function start(d: Duck, state: DuckState, wait: number): 'dive' | 'rise' | null {
  d.state = state
  d.t = 0
  d.wait = wait
  return state === 'dive' ? 'dive' : state === 'rise' ? 'rise' : null
}

const sphere = (rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz)

/** A common eider, drake: white back and breast, black belly, flanks and cap, a pale bill. About 60 cm. */
export function eiderGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { shape: sphere(0.17, 0.12, 0.35), color: '#0b0c0f', at: [0, 0.0, -0.02] },
    { shape: sphere(0.165, 0.1, 0.31), color: '#e9eef0', at: [0, 0.07, 0.02] },
    { shape: sphere(0.15, 0.14, 0.17), color: '#eef1f2', at: [0, 0.11, 0.2] },
    { shape: sphere(0.07, 0.15, 0.07), color: '#e6ecee', at: [0, 0.22, 0.28], turn: [-0.3, 0, 0] },
    { shape: sphere(0.085, 0.085, 0.125), color: '#eef1f2', at: [0, 0.34, 0.33] },
    { shape: sphere(0.078, 0.04, 0.115), color: '#0a0b0d', at: [0, 0.385, 0.325] },
    { shape: sphere(0.03, 0.03, 0.05), color: '#8da08a', at: [0, 0.325, 0.25] },
    { shape: rod(0.034, 0.15, 10, 0.016), color: '#b9bd9e', at: [0, 0.32, 0.47], turn: [Math.PI / 2 + 0.1, 0, 0] },
    { shape: sphere(0.07, 0.045, 0.14), color: '#0b0c0f', at: [0, 0.05, -0.36], turn: [0.25, 0, 0] },
    { shape: sphere(0.03, 0.09, 0.2), color: '#0d0e11', at: [0.15, 0.06, -0.1], turn: [0, 0, -0.5] },
    { shape: sphere(0.03, 0.09, 0.2), color: '#0d0e11', at: [-0.15, 0.06, -0.1], turn: [0, 0, 0.5] },
  ]
  return mergeParts(parts)
}
