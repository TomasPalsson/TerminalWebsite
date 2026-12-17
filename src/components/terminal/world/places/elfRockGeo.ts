import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { tube } from '../../room/geometry'

export type Vec3 = [number, number, number]

/**
 * One piece of the village. `id` picks how it moves in the vertex shader (0 still, 1 mill wheel, 2 bell, 3 washing,
 * 4 hanging lantern) about `pivot` and `axis`; `win` is the glow index that dims it (windows, mushrooms).
 */
export type Piece = { shape: THREE.BufferGeometry; color: string; m: THREE.Matrix4; id?: number; pivot?: Vec3; axis?: Vec3; win?: number }

const EULER = new THREE.Euler()
const QUAT = new THREE.Quaternion()

/** A piece at a place, turned (x, y, z radians) and scaled */
export function put(shape: THREE.BufferGeometry, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]): Piece {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), QUAT.setFromEuler(EULER.set(...turn)).clone(), new THREE.Vector3(...scale))
  return { shape, color, m }
}

/** Moves a set of pieces as one: origin and a turn about the vertical */
export function frame(pieces: Piece[], origin: Vec3, yaw: number): Piece[] {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(...origin)
  const v = new THREE.Vector3()
  return pieces.map((p) => ({
    ...p,
    m: m.clone().multiply(p.m),
    pivot: p.pivot && (v.set(...p.pivot).applyMatrix4(m).toArray() as Vec3),
    axis: p.axis && (v.set(...p.axis).transformDirection(m).toArray() as Vec3),
  }))
}

/** Marks pieces as moving parts */
export const moving = (pieces: Piece[], id: number, pivot: Vec3, axis: Vec3): Piece[] => pieces.map((p) => ({ ...p, id, pivot, axis }))

/** Marks pieces as lit by one of the glow levels */
export const lit = (pieces: Piece[], win: number): Piece[] => pieces.map((p) => ({ ...p, win }))

const tint = new THREE.Color()

/** Brass, ice and birch bark are told apart by colour: the shader gives them their shine and keeps snow off them */
export const BRASS = '#b58a35'
export const BRASS_LIGHT = '#caa24a'
export const ICE = '#9bc4dd'
export const BIRCH = '#b2aea3'
const finish = (p: Piece) => p.win ?? (p.color === BRASS || p.color === BRASS_LIGHT ? -2 : p.color === ICE ? -3 : p.color === BIRCH ? -4 : -1)

/** Merges pieces into one geometry: position, normal, uv, color, aMove (id, pivot) and aAxis, aWin */
export function bake(pieces: Piece[]): THREE.BufferGeometry {
  const parts = pieces.map((p) => {
    const g = p.shape.index ? p.shape.toNonIndexed() : p.shape.clone()
    if (!g.attributes.normal) g.computeVertexNormals()
    g.applyMatrix4(p.m)
    const n = g.attributes.position.count
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2))
    Object.keys(g.attributes).forEach((name) => !['position', 'normal', 'uv'].includes(name) && g.deleteAttribute(name))
    g.clearGroups()
    const fill = (size: number, ...values: number[]) => new THREE.BufferAttribute(new Float32Array(n * size).map((_, i) => values[i % size]), size)
    g.setAttribute('color', fill(3, ...tint.set(p.color).toArray()))
    g.setAttribute('aMove', fill(4, p.id ?? 0, ...(p.pivot ?? [0, 0, 0])))
    g.setAttribute('aAxis', fill(4, ...(p.axis ?? [0, 1, 0]), finish(p)))
    return g
  })
  return mergeGeometries(parts)
}

export const ball = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h)

/**
 * A block with its edges rounded in the shading only: twelve faces' worth of triangles instead of hundreds, and still catches the
 * light on its corners the way worn stone and wood do
 */
export function box(w: number, h: number, d: number, round = 0.3): THREE.BufferGeometry {
  const cuts = round > 0.006 ? 2 : 1
  const g = new THREE.BoxGeometry(w, h, d, cuts, cuts, cuts)
  const p = g.attributes.position
  const n = g.attributes.normal
  const v = new THREE.Vector3()
  const k = Math.min(1, Math.max(0.15, round * 30))
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) / (w / 2), p.getY(i) / (h / 2), p.getZ(i) / (d / 2))
    v.multiplyScalar(0.55 * k).add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

/** Arched door or window slab: rounded top, flat foot, softened edge */
export function arch(w: number, h: number, depth: number, bevel = 0.012): THREE.BufferGeometry {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, 0)
  s.lineTo(r, 0)
  s.lineTo(r, h - r)
  s.absarc(0, h - r, r, 0, Math.PI, false)
  s.lineTo(-r, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 })
  g.translate(0, 0, -depth / 2)
  return toCreasedNormals(g, 0.6)
}

export const disc = (r: number, sides = 20) => new THREE.CircleGeometry(r, sides)
export const ring = (r: number, thick: number, sides = 20) => new THREE.TorusGeometry(r, thick, 4, Math.min(sides, 22))

/** A flat stone: a squashed ball with a wobbling outline, flat underneath */
export function pebble(w: number, h: number, d: number, seed: number, top = 1, detail = 1): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 8 * detail, 5 * detail)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const bump = 1 + 0.12 * Math.sin(x * 3.1 + seed * 7) * Math.cos(z * 2.7 + seed * 3) + 0.06 * Math.sin(y * 5 + seed)
    p.setXYZ(i, x * w * bump, Math.min(Math.max(y, -0.35), top) * h, z * d * bump)
  }
  g.computeVertexNormals()
  return g
}

/** A limb that thins towards its end: a few tubes of shrinking radius, joined end to end */
export function limb(points: Vec3[], radius: number, color: string, taper = 0.78, fine = true): Piece[] {
  const curve = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)))
  const steps = 4
  return Array.from({ length: steps }, (_, i) => {
    const run = Array.from({ length: 4 }, (_, k) => curve.getPoint((i + k / 3) / steps).toArray() as Vec3)
    return put(tube(run, radius * (1 - (i / steps) * taper), fine ? 7 : 4, fine ? 7 : 3), color)
  })
}

