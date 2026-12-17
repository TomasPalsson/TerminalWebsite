import { seededRandom } from '../../random'
import { groundAt } from '../terrain'
import { MeshBuilder, rgb } from './woodMesh'

export type TrailKind = 'fox' | 'hare' | 'bird' | 'mouse'
/** Somebody's night walk, from one spot to another; the mouse's ends where an owl came down */
export type Trail = { kind: TrailKind; from: [number, number]; to: [number, number]; seed: number }

const PIT = rgb('#8197b8')
const RIM = rgb('#cddbee')
const DISTURBED = rgb('#aebfd8')
/** Prints are laid on the snow this far up, since the land is only a mesh of metre-wide cells */
const LIFT = 0.045

type Frame = { x: number; z: number; fx: number; fz: number }

/** A flat oval, hugging the ground, `u` along the walker's heading and `v` across */
function oval(b: MeshBuilder, f: Frame, u: number, v: number, ru: number, rv: number, c: ReturnType<typeof rgb>, lift: number) {
  const at = (du: number, dv: number): [number, number, number] => {
    const [x, z] = [f.x + f.fx * (u + du) - f.fz * (v + dv), f.z + f.fz * (u + du) + f.fx * (v + dv)]
    return [x, groundAt(x, z) + lift, z]
  }
  const sides = 6
  const middle = b.vert(at(0, 0), c)
  const ring = Array.from({ length: sides }, (_, k) => b.vert(at(Math.cos((k / sides) * 6.283) * ru, Math.sin((k / sides) * 6.283) * rv), c))
  for (let k = 0; k < sides; k++) b.tri(middle, ring[(k + 1) % sides], ring[k])
}

/** A pressed hollow with a raised, lighter rim */
function dent(b: MeshBuilder, f: Frame, u: number, v: number, ru: number, rv: number) {
  oval(b, f, u, v, ru * 1.4, rv * 1.4, RIM, LIFT)
  oval(b, f, u, v, ru, rv, PIT, LIFT + 0.006)
}

function fox(b: MeshBuilder, f: Frame, side: number) {
  dent(b, f, 0, side * 0.05, 0.026, 0.02)
  for (let t = 0; t < 4; t++) dent(b, f, 0.04 + (t === 1 || t === 2 ? 0.015 : 0), side * 0.05 + (t - 1.5) * 0.02, 0.011, 0.008)
}

function hare(b: MeshBuilder, f: Frame, step: number) {
  if (step % 4 === 0) {
    dent(b, f, 0, -0.06, 0.07, 0.025)
    dent(b, f, 0, 0.06, 0.07, 0.025)
  } else if (step % 4 === 2) {
    dent(b, f, -0.3, 0, 0.03, 0.02)
    dent(b, f, -0.15, 0.04, 0.03, 0.02)
  }
}

function bird(b: MeshBuilder, f: Frame, side: number) {
  for (let t = -1; t <= 1; t++) dent(b, f, 0.02, side * 0.03 + t * 0.012, 0.022, 0.0035)
  dent(b, f, -0.012, side * 0.03, 0.01, 0.0035)
}

function mouse(b: MeshBuilder, f: Frame, side: number) {
  dent(b, f, 0, side * 0.012, 0.007, 0.005)
  oval(b, f, -0.06, 0, 0.05, 0.004, PIT, LIFT + 0.004)
}

/** Where it came down: the snow stirred, the sweep of both wings on either side */
function strike(b: MeshBuilder, f: Frame, random: () => number) {
  oval(b, f, 0.1, 0, 0.2, 0.17, DISTURBED, LIFT - 0.005)
  oval(b, f, 0.1, 0, 0.08, 0.06, PIT, LIFT + 0.004)
  for (const side of [-1, 1])
    for (let k = 0; k < 7; k++) {
      const a = 0.25 + k * 0.17
      const fan: Frame = { ...f, fx: f.fx * Math.cos(side * a) - f.fz * Math.sin(side * a), fz: f.fx * Math.sin(side * a) + f.fz * Math.cos(side * a) }
      dent(b, fan, 0.38 + random() * 0.08 - k * 0.012, 0.1 * side, 0.12 - k * 0.006, 0.012)
    }
}

const STRIDE: Record<TrailKind, number> = { fox: 0.36, hare: 0.45, bird: 0.1, mouse: 0.06 }

/** Lays a trail's prints on the snow */
export function addTrail(b: MeshBuilder, { kind, from, to, seed }: Trail): void {
  const random = seededRandom(seed)
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(dx, dz)
  const [ux, uz] = [dx / length, dz / length]
  const sway = kind === 'hare' ? 0.3 : 1.1
  const wave = 5 + random() * 3
  const pointAt = (s: number): [number, number] => {
    const off = Math.sin((s / length) * wave) * sway * Math.sin((s / length) * Math.PI)
    return [from[0] + ux * s - uz * off, from[1] + uz * s + ux * off]
  }
  const steps = Math.floor(length / STRIDE[kind])
  let frame: Frame = { x: from[0], z: from[1], fx: ux, fz: uz }
  for (let i = 0; i < steps; i++) {
    const [x, z] = pointAt(i * STRIDE[kind])
    const [nx, nz] = pointAt(i * STRIDE[kind] + 0.2)
    const h = Math.hypot(nx - x, nz - z) || 1
    frame = { x, z, fx: (nx - x) / h, fz: (nz - z) / h }
    const side = i % 2 ? 1 : -1
    if (kind === 'fox') fox(b, frame, side)
    else if (kind === 'hare') hare(b, frame, i)
    else if (kind === 'bird') bird(b, frame, side)
    else mouse(b, frame, side)
  }
  if (kind === 'mouse') strike(b, { ...frame, x: to[0], z: to[1] }, random)
}

/** Circles along a trail, for keeping trees off it */
export function trailCircles({ from, to }: Trail): { x: number; z: number; r: number }[] {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 1.6))
  return Array.from({ length: n + 1 }, (_, i) => ({ x: from[0] + ((to[0] - from[0]) * i) / n, z: from[1] + ((to[1] - from[1]) * i) / n, r: 1.8 }))
}
