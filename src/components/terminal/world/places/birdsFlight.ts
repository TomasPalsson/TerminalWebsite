import * as THREE from 'three'

/** Where a bird is and how it holds itself: heading about y (0 = towards +z), nose up, and a roll into the turn */
export type Pose = { x: number; y: number; z: number; heading: number; pitch: number; bank: number }
export type Perch = { x: number; y: number; z: number; face: number }
type Ground = (x: number, z: number) => number

export const newPose = (): Pose => ({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 })

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const [A, B, C] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
/** Metres between the points a heading is measured across */
const SPAN = 0.6

/** How steeply a bird flying at `speed` leans into a turn of `turning` radians a metre: what keeps it from skidding */
export const bankFor = (speed: number, turning: number) => clamp(Math.atan((speed * speed * turning) / 9.8), -0.95, 0.95)

/** A way through the air, as a smooth line through points; asked for by metres flown */
export class Route {
  readonly length: number
  private readonly curve: THREE.CatmullRomCurve3

  constructor(points: THREE.Vector3[]) {
    this.curve = new THREE.CatmullRomCurve3(points, false, 'centripetal')
    this.curve.arcLengthDivisions = points.length * 24
    this.length = this.curve.getLength()
  }

  /** The pose `metres` along, for a bird moving at `speed`. The heading is the way the line runs there. */
  at(metres: number, speed: number, out: Pose): Pose {
    const s = clamp(metres, 0, this.length)
    const [s0, s1] = [Math.max(0, s - SPAN), Math.min(this.length, s + SPAN)]
    this.curve.getPointAt(s0 / this.length, A)
    this.curve.getPointAt(s / this.length, B)
    this.curve.getPointAt(s1 / this.length, C)
    const [before, after] = [Math.atan2(B.x - A.x, B.z - A.z), Math.atan2(C.x - B.x, C.z - B.z)]
    const run = Math.hypot(C.x - A.x, C.z - A.z)
    out.x = B.x
    out.y = B.y
    out.z = B.z
    out.heading = Math.atan2(C.x - A.x, C.z - A.z)
    out.pitch = Math.atan2(C.y - A.y, Math.max(run, 1e-3))
    // Turning left (heading growing) drops the left wing
    out.bank = s0 === 0 || s1 === this.length ? 0 : -bankFor(speed, wrap(after - before) / Math.max(s1 - s0, 1e-3) * 2)
    return out
  }
}

/**
 * Share of a journey done at share `u` of its time, for something that comes up to its full speed over the first
 * `edge` of the time and loses it over the last. It sets out at `from` and arrives at `to`, both as shares of that
 * full speed: 0 is standing still, which is what keeps a landing from sliding.
 */
export function paced(u: number, from = 0, to = 0, edge = 0.22): number {
  const t = clamp(u, 0, 1)
  const whole = 1 - (edge * (2 - from - to)) / 2
  const [up, down] = [Math.min(t, edge), Math.max(0, t - (1 - edge))]
  const rising = from * up + ((1 - from) * up * up) / (2 * edge)
  const falling = down - ((1 - to) * down * down) / (2 * edge)
  return (rising + clamp(t - edge, 0, 1 - 2 * edge) + falling) / whole
}

/** How fast `paced` is going at `u`, as a share of the journey's average speed */
export function pacedSpeed(u: number, from = 0, to = 0, edge = 0.22): number {
  const t = clamp(u, 0, 1)
  const whole = 1 - (edge * (2 - from - to)) / 2
  if (t < edge) return (from + ((1 - from) * t) / edge) / whole
  if (t > 1 - edge) return (to + ((1 - to) * (1 - t)) / edge) / whole
  return 1 / whole
}

/** A journey that starts and ends at rest */
export const eased = (u: number, edge = 0.22) => paced(u, 0, 0, edge)
export const easedSpeed = (u: number, edge = 0.22) => pacedSpeed(u, 0, 0, edge)

/** How far out from a perch its turns begin and end, and the radius of them: as tight as a raven at speed goes round */
const LEAVE = 5
const ARRIVE = 6
const RADIUS = 7
const FULL = Math.PI * 2
/** A turn so nearly all the way round that it is really no turn at all */
const sweepOf = (a: number) => (((a % FULL) + FULL) % FULL > FULL - 0.05 ? 0 : ((a % FULL) + FULL) % FULL)

type Spot = { x: number; z: number }
/** The middle of the circle a bird at `p` heading `heading` goes round when it turns to `side` */
const hub = (p: Spot, heading: number, side: number): Spot => ({ x: p.x + Math.sin(heading + (side * Math.PI) / 2) * RADIUS, z: p.z + Math.cos(heading + (side * Math.PI) / 2) * RADIUS })

/** Adds the points of a turn round `c` from one heading through `sweep` radians, an eighth of a circle apart */
function arc(out: Spot[], c: Spot, heading: number, sweep: number, side: number) {
  const steps = Math.ceil(sweep / (Math.PI / 4))
  for (let i = 0; i <= steps; i++) {
    const a = heading + side * sweep * (steps ? i / steps : 0) + (side * Math.PI) / 2
    const spot = { x: c.x - Math.sin(a) * RADIUS, z: c.z - Math.cos(a) * RADIUS }
    const last = out[out.length - 1]
    if (!last || Math.hypot(spot.x - last.x, spot.z - last.z) > 1.5) out.push(spot)
  }
}

/** The way over the ground from `from` heading one way to `to` heading another: a turn, a straight, a turn the same way */
export function turns(from: Spot, leaving: number, to: Spot, arriving: number, side: number): Spot[] {
  const [first, second] = [hub(from, leaving, side), hub(to, arriving, side)]
  const apart = Math.hypot(second.x - first.x, second.z - first.z)
  const across = apart > 0.5 ? Math.atan2(second.x - first.x, second.z - first.z) : leaving
  const out: Spot[] = []
  arc(out, first, leaving, sweepOf((across - leaving) * side), side)
  arc(out, second, across, sweepOf((arriving - across) * side), side)
  return out
}

/**
 * From one perch up over the land and down onto another. The bird leaves the way it faces, turns onto a straight
 * line for the other, and turns again to come in over its own tail, so that it lands facing the way the perch faces;
 * no turn is tighter than it can fly. `side` is which way it turns (1 or -1), `height` how far it tops out above
 * the perches.
 */
export function perchToPerch(from: Perch, to: Perch, ground: Ground, side = 1, height = 7): THREE.Vector3[] {
  const [fx, fz, gx, gz] = [Math.sin(from.face), Math.cos(from.face), Math.sin(to.face), Math.cos(to.face)]
  const way = turns({ x: from.x + fx * LEAVE, z: from.z + fz * LEAVE }, from.face, { x: to.x - gx * ARRIVE, z: to.z - gz * ARRIVE }, to.face, side)
  const points = [new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(from.x + fx * 1.6, from.y + 0.7, from.z + fz * 1.6)]
  way.forEach((spot, i) => {
    const k = way.length > 1 ? i / (way.length - 1) : 0.5
    const over = from.y + (to.y - from.y) * k + 2.4 + (height - 2.4) * Math.sin(k * Math.PI)
    // Nothing in between may be under the snow, or skim it or a roof; at either end it is still on its way up or down
    const clear = ground(spot.x, spot.z) + (i === 0 || i === way.length - 1 ? 2.4 : 4.5)
    points.push(new THREE.Vector3(spot.x, Math.max(over, clear), spot.z))
  })
  points.push(new THREE.Vector3(to.x - gx * 3.2, to.y + 1.5, to.z - gz * 3.2))
  points.push(new THREE.Vector3(to.x - gx * 0.9, to.y + 0.38, to.z - gz * 0.9))
  points.push(new THREE.Vector3(to.x, to.y, to.z))
  return points
}

/** A lane a gull keeps to over the water: a ring, or an eight laid on its side, drifting up and down as it goes */
export type Lane = { x: number; z: number; rx: number; rz: number; y: number; swell: number; period: number; eight: boolean; phase: number }

function laneSpot(lane: Lane, t: number, out: THREE.Vector3): THREE.Vector3 {
  const a = (t / lane.period) * Math.PI * 2 + lane.phase
  const z = lane.eight ? Math.sin(a * 2) * lane.rz : Math.cos(a) * lane.rz
  return out.set(lane.x + Math.sin(a) * lane.rx, lane.y + Math.sin(a * 0.37 + lane.phase * 2) * lane.swell, lane.z + z)
}

/** Where a gull on a lane is at time `t`, facing the way it is going and leaning into its turn */
export function onLane(lane: Lane, t: number, out: Pose): Pose {
  const h = 0.25
  laneSpot(lane, t - h, A)
  laneSpot(lane, t + h, C)
  laneSpot(lane, t, B)
  const [before, after] = [Math.atan2(B.x - A.x, B.z - A.z), Math.atan2(C.x - B.x, C.z - B.z)]
  const run = Math.hypot(C.x - A.x, C.z - A.z)
  const speed = run / (2 * h)
  out.x = B.x
  out.y = B.y
  out.z = B.z
  out.heading = Math.atan2(C.x - A.x, C.z - A.z)
  out.pitch = Math.atan2(C.y - A.y, Math.max(run, 1e-3))
  out.bank = -bankFor(speed, wrap(after - before) / Math.max(run / 2, 1e-3))
  return out
}

/** Gulls glide most of the time and row for a few beats every so often, each on its own clock; climbing takes rowing too */
export function rowing(t: number, seed: number, pitch = 0): boolean {
  const every = 11 + (seed % 5) * 1.7
  return (t + seed * 3.3) % every < 2.6 || pitch > 0.07
}
