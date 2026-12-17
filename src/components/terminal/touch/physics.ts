import { DESK_TOP_Y, MONITOR_TOP_Y, ROOM } from '../exhibits'
import { UNIT_TOP } from '../room/computerParts'

export type Vec = { x: number; y: number; z: number }
const vec = (x = 0, y = 0, z = 0): Vec => ({ x, y, z })

/** Something loose: where it belongs, where it is, and how it is moving */
export type Body = {
  readonly home: Vec
  /** Reach from its middle, for bumping into other things */
  readonly radius: number
  at: Vec
  velocity: Vec
  /** Tumble, in radians around each axis, and how fast */
  turn: Vec
  spin: Vec
  /** Where a hand is taking it, or null */
  hand: Vec | null
  asleep: boolean
  /** Height of open ground, outdoors; indoors there are a desk, a floor and walls */
  readonly ground?: (x: number, z: number) => number
  /** Seconds it has lain somewhere other than on the desk */
  lost: number
}

export const makeBody = (home: [number, number, number], radius: number, ground?: Body['ground']): Body => ({
  ground, home: vec(...home), radius, at: vec(...home), velocity: vec(), turn: vec(), spin: vec(), hand: null, asleep: true, lost: 0,
})

type Slab = { minX: number; maxX: number; minZ: number; maxZ: number; top: number }
/** What things land on, besides the floor */
const SLABS: Slab[] = [
  { minX: -1.3, maxX: 1.3, minZ: -0.7, maxZ: 1.0, top: DESK_TOP_Y },
  { minX: -0.3, maxX: 0.3, minZ: -0.2, maxZ: 0.32, top: UNIT_TOP },
  { minX: -0.25, maxX: 0.25, minZ: -0.12, maxZ: 0.29, top: MONITOR_TOP_Y },
]

const GRAVITY = 6.5
const BOUNCE = 0.38
const FRICTION = 4.5
/** Slower than this, it has stopped */
const STILL = 0.05
const MAX_SPEED = 7
/** Things that end up on the floor find their own way home after this long */
export const LOST_SECONDS = 9
const STEP = 0.06

const over = (s: Slab, p: Vec) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ
const length = (v: Vec) => Math.hypot(v.x, v.y, v.z)
const nearHome = (b: Body) => Math.hypot(b.at.x - b.home.x, b.at.z - b.home.z) < 0.07

/** Height of what is under a body. Its own place counts, as some things stand on other things. */
function support(b: Body): number {
  if (b.ground) {
    const snow = b.ground(b.at.x, b.at.z)
    return nearHome(b) && b.at.y >= b.home.y - STEP ? Math.max(b.home.y, snow) : snow
  }
  const under = SLABS.filter((s) => over(s, b.at) && b.at.y >= s.top - STEP).map((s) => s.top)
  if (nearHome(b) && b.at.y >= b.home.y - STEP) under.push(b.home.y)
  return Math.max(ROOM.floorY, ...under)
}

/** Keeps it out of the walls and the sides of the computer */
function collide(b: Body, before: Vec) {
  if (b.ground) return
  const { at, velocity } = b
  const r = b.radius
  for (const [axis, lo, hi] of [['x', ROOM.minX, ROOM.maxX], ['z', ROOM.minZ, ROOM.maxZ]] as const) {
    const held = Math.min(hi - r, Math.max(lo + r, at[axis]))
    if (held !== at[axis]) velocity[axis] *= -BOUNCE
    at[axis] = held
  }
  if (at.y > ROOM.ceilingY - r * 2) {
    at.y = ROOM.ceilingY - r * 2
    velocity.y = -Math.abs(velocity.y) * BOUNCE
  }
  SLABS.forEach((s) => {
    if (!over(s, at) || over(s, before) || at.y >= s.top - STEP || at.y < s.top - 0.5) return
    const side = before.x <= s.minX || before.x >= s.maxX ? 'x' : 'z'
    at[side] = before[side]
    velocity[side] *= -BOUNCE
  })
}

const TURN = Math.PI * 2

/** On the ground it slides to a stop and settles upright */
function settle(b: Body, dt: number) {
  const drag = Math.exp(-FRICTION * dt)
  b.velocity.x *= drag
  b.velocity.z *= drag
  b.spin.y *= drag
  b.spin.x = b.spin.z = 0
  const ease = 1 - Math.exp(-9 * dt)
  b.turn.x += (Math.round(b.turn.x / TURN) * TURN - b.turn.x) * ease
  b.turn.z += (Math.round(b.turn.z / TURN) * TURN - b.turn.z) * ease
}

function follow(b: Body, hand: Vec, dt: number) {
  const pull = 1 - Math.exp(-18 * dt)
  for (const axis of ['x', 'y', 'z'] as const) {
    const move = (hand[axis] - b.at[axis]) * pull
    b.at[axis] += move
    b.velocity[axis] += (move / dt - b.velocity[axis]) * 0.35
  }
  // Swings from the fingers
  b.turn.z += (-b.velocity.x * 0.18 - b.turn.z) * pull * 0.5
  b.turn.x += (b.velocity.z * 0.18 - b.turn.x) * pull * 0.5
}

/** Moves one body; returns how hard it landed, 0 for not at all */
export function stepBody(b: Body, dt: number, gravity: boolean): number {
  if (b.asleep) return 0
  const before = { ...b.at }
  if (b.hand) {
    follow(b, b.hand, dt)
    collide(b, before)
    b.at.y = Math.max(b.at.y, support(b))
    return 0
  }
  if (gravity) b.velocity.y -= GRAVITY * dt
  for (const axis of ['x', 'y', 'z'] as const) {
    b.at[axis] += b.velocity[axis] * dt
    b.turn[axis] += b.spin[axis] * dt
    if (!gravity) b.velocity[axis] *= Math.exp(-0.25 * dt)
  }
  collide(b, before)
  const ground = support(b)
  if (b.at.y > ground + 1e-4) return 0
  const impact = Math.max(0, -b.velocity.y)
  b.at.y = ground
  b.velocity.y = impact > 0.5 ? impact * BOUNCE : 0
  if (b.velocity.y > 0) {
    b.spin.x *= 0.5
    b.spin.z *= 0.5
    return impact
  }
  if (gravity) settle(b, dt)
  rest(b, ground, dt)
  return impact
}

const square = (a: number) => Math.abs(a - Math.round(a / TURN) * TURN) < 0.01

function rest(b: Body, ground: number, dt: number) {
  const moving = length(b.velocity) > STILL || !square(b.turn.x) || !square(b.turn.z)
  if (moving) return
  const onFloor = !b.ground && ground === ROOM.floorY && b.home.y > ground + 0.1
  if (!onFloor) {
    b.asleep = true
    b.velocity = vec()
    return
  }
  b.lost += dt
  if (b.lost > LOST_SECONDS) sendHome(b)
}

/** Back where it belongs, dropped in from a little above */
export function sendHome(b: Body) {
  b.at = vec(b.home.x, b.home.y + 0.12, b.home.z)
  b.velocity = vec()
  b.turn = vec()
  b.spin = vec()
  b.lost = 0
  b.asleep = false
}

export function grab(b: Body) {
  b.hand = { ...b.at }
  b.asleep = false
  b.lost = 0
}

/** Opens the hand; `push` is added to the speed it already has */
export function release(b: Body, push: Vec = vec()) {
  b.hand = null
  for (const axis of ['x', 'y', 'z'] as const) b.velocity[axis] += push[axis]
  const speed = length(b.velocity)
  const k = speed > MAX_SPEED ? MAX_SPEED / speed : 1
  for (const axis of ['x', 'y', 'z'] as const) b.velocity[axis] *= k
  // Thrown things tumble the way they fly
  b.spin = vec(b.velocity.z * 2.2, b.velocity.x * 0.8, -b.velocity.x * 2.2)
}

/** A moving body knocks into whatever it flies through; returns the ones it hit */
export function knock(mover: Body, others: Iterable<Body>): Body[] {
  const speed = length(mover.velocity)
  if (mover.hand || mover.asleep || speed < 0.7) return []
  const hit: Body[] = []
  for (const other of others) {
    if (other === mover || other.hand) continue
    const d = vec(other.at.x - mover.at.x, other.at.y - mover.at.y, other.at.z - mover.at.z)
    const apart = length(d)
    if (apart > (mover.radius + other.radius) * 0.9 || apart < 1e-4) continue
    const closing = (axis: 'x' | 'y' | 'z') => (mover.velocity[axis] - other.velocity[axis]) * d[axis]
    const along = (closing('x') + closing('y') + closing('z')) / apart
    // Already on its way past, or the other is getting away
    if (along < 0.3) continue
    for (const axis of ['x', 'y', 'z'] as const) {
      other.velocity[axis] += (d[axis] / apart) * along * 0.75
      mover.velocity[axis] -= (d[axis] / apart) * along * 0.7
    }
    other.velocity.y += along * 0.25
    other.spin = vec(other.velocity.z * 2, 0, -other.velocity.x * 2)
    other.asleep = false
    hit.push(other)
  }
  return hit
}
