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
 * Share of a journey done at share `u` of its time, for something that gathers speed over the first `edge` of the
 * time and loses it over the last: it arrives standing still, which is what keeps a landing from sliding.
 */
export function eased(u: number, edge = 0.22): number {
  const t = clamp(u, 0, 1)
  const top = 1 / (1 - edge)
  if (t < edge) return (top * t * t) / (2 * edge)
  if (t > 1 - edge) return 1 - (top * (1 - t) * (1 - t)) / (2 * edge)
  return top * (t - edge / 2)
}

/** How fast `eased` is going at `u`, as a share of the journey's average speed */
export function easedSpeed(u: number, edge = 0.22): number {
  const t = clamp(u, 0, 1)
  return (Math.min(t, edge, 1 - t) / edge) / (1 - edge)
}

/**
 * From one perch up into a wide turn over the land and down onto another. The bird leaves the way it faces, climbs,
 * swings round a point beside the straight line between the two, and comes in low from behind where it will stand.
 * `side` is which way the turn goes (1 or -1), `height` how far above the higher perch it tops out.
 */
export function perchToPerch(from: Perch, to: Perch, ground: Ground, side = 1, height = 7): THREE.Vector3[] {
  const [dx, dz] = [to.x - from.x, to.z - from.z]
  const far = Math.max(Math.hypot(dx, dz), 1)
  const [ux, uz] = [dx / far, dz / far]
  const radius = clamp(far * 0.5, 5, 11)
  // The middle of the turn stands off to one side of the way across
  const [cx, cz] = [(from.x + to.x) / 2 - uz * side * radius * 0.7, (from.z + to.z) / 2 + ux * side * radius * 0.7]
  const start = Math.atan2(from.x + Math.sin(from.face) * 3 - cx, from.z + Math.cos(from.face) * 3 - cz)
  const points = [new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(from.x + Math.sin(from.face) * 1.6, from.y + 0.7, from.z + Math.cos(from.face) * 1.6)]
  const steps = 5
  for (let i = 0; i <= steps; i++) {
    const a = start + side * (i / steps) * Math.PI * 1.5
    const rise = Math.sin(((i + 1) / (steps + 2)) * Math.PI)
    points.push(new THREE.Vector3(cx + Math.sin(a) * radius, Math.max(from.y, to.y) + 2 + (height - 2) * rise, cz + Math.cos(a) * radius))
  }
  // In over its own tail, so that it lands facing the way the perch faces
  points.push(new THREE.Vector3(to.x - Math.sin(to.face) * 3.2, to.y + 1.5, to.z - Math.cos(to.face) * 3.2))
  points.push(new THREE.Vector3(to.x - Math.sin(to.face) * 0.9, to.y + 0.38, to.z - Math.cos(to.face) * 0.9))
  points.push(new THREE.Vector3(to.x, to.y, to.z))
  // Nothing in between may be under the snow, or skim it or a roof
  for (let i = 2; i < points.length - 2; i++) points[i].y = Math.max(points[i].y, ground(points[i].x, points[i].z) + 4.5)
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
