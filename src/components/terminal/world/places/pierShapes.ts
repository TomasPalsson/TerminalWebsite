import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { box, rod, tube, type Part } from '../../room/geometry'

export type Vec3 = [number, number, number]

const UP = new THREE.Vector3(0, 1, 0)

/** A block. Soft edges only from a radius of 1 cm: below that nobody sees them and each costs a hundred triangles. */
export const slab = (w: number, h: number, d: number, radius = 0): THREE.BufferGeometry => (radius >= 0.01 ? box(w, h, d, 0.0035) : new THREE.BoxGeometry(w, h, d))

/** A board whose top edges are worn round, lying across x */
export function plank(length: number, width: number, thick: number, wear = 0.012): THREE.BufferGeometry {
  const [hw, ht, c] = [width / 2, thick / 2, Math.min(wear, width / 3)]
  const outline = new THREE.Shape([new THREE.Vector2(-hw, -ht), new THREE.Vector2(hw, -ht), new THREE.Vector2(hw, ht - c), new THREE.Vector2(hw - c, ht), new THREE.Vector2(-hw + c, ht), new THREE.Vector2(-hw, ht - c)])
  const g = new THREE.ExtrudeGeometry(outline, { depth: length, bevelEnabled: false })
  g.translate(0, 0, -length / 2)
  g.rotateY(Math.PI / 2)
  return g
}

/** Position, turn and length for a rod-shaped part (axis Y) that runs from a to b */
export function between(a: Vec3, b: Vec3): { at: Vec3; turn: Vec3; length: number } {
  const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()))
  return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], turn: [e.x, e.y, e.z], length: dir.length() }
}

/** A thin rod from a to b */
export function stick(a: Vec3, b: Vec3, radius: number, color: string, top = radius, sides = 6): Part {
  const { at, turn, length } = between(a, b)
  return { shape: rod(radius, length, sides, top), color, at, turn }
}

/** A flattened ball, the shape of nearly everything alive */
export const blob = (rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, 10, 6).scale(rx, ry, rz)

/** Roughs a surface up: every vertex moves out or in by up to `amount`, the same push for the same point so it stays whole, and the skin stays smooth */
export function chip(shape: THREE.BufferGeometry, amount: number, seed = 1): THREE.BufferGeometry {
  const g = shape.clone()
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const welded = mergeVertices(g, 1e-4)
  const { position } = welded.attributes
  const at = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i)
    const h = Math.sin(at.x * 127.1 + at.y * 311.7 + at.z * 74.7 + seed * 19.3) * 43758.5453
    const len = Math.hypot(at.x, at.z) || 1
    const push = (h - Math.floor(h) - 0.5) * 2 * amount
    position.setXYZ(i, at.x + (at.x / len) * push, at.y, at.z + (at.z / len) * push)
  }
  welded.computeVertexNormals()
  return welded
}

/** A heap of snow: a flattened dome sitting on y */
export const drift = (x: number, y: number, z: number, rx: number, h: number, rz = rx): Part => ({
  shape: new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(rx, h, rz),
  color: '#dfe9f5',
  at: [x, y, z],
})

/** Rope laid down in a flat spiral, `turns` times round */
export function coil(x: number, y: number, z: number, radius: number, turns: number, tint: string, tilt = 0): Part[] {
  const points: Vec3[] = Array.from({ length: turns * 10 + 1 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2
    const r = radius * (1 - (i / (turns * 10)) * 0.55)
    return [Math.cos(a) * r, (i / 10) * 0.03, Math.sin(a) * r]
  })
  return [
    { shape: tube(points, 0.018, 5, points.length), color: tint, at: [x, y + 0.02, z], turn: [tilt, 0, 0] },
    { shape: tube([[0, 0.02, 0], [0.12, 0.05, 0.1], [radius * 0.5, 0.04, radius * 0.8], [radius + 0.1, 0.0, radius + 0.15]], 0.016, 5), color: tint, at: [x, y, z] },
  ]
}

/** A slatted fish crate, open at the top, size w × h × d */
export function crate(x: number, y: number, z: number, turn: number, w = 0.62, h = 0.34, d = 0.42, tint = '#6b5a44'): Part[] {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const at = (px: number, py: number, pz: number): Vec3 => [x + px * c + pz * s, y + py, z - px * s + pz * c]
  const parts: Part[] = []
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) parts.push({ shape: slab(0.045, h, 0.045, 0.002), color: '#3f3427', at: at((sx * (w - 0.045)) / 2, h / 2, (sz * (d - 0.045)) / 2), turn: [0, turn, 0] })
  for (let k = 0; k < 3; k++) {
    const yy = 0.06 + k * ((h - 0.1) / 2.2)
    for (const side of [-1, 1]) {
      parts.push({ shape: slab(w, 0.07, 0.022), color: tint, at: at(0, yy + 0.03, (side * (d - 0.022)) / 2), turn: [0, turn, 0] })
      parts.push({ shape: slab(0.022, 0.07, d - 0.04), color: tint, at: at((side * (w - 0.022)) / 2, yy + 0.03, 0), turn: [0, turn, 0] })
    }
  }
  parts.push({ shape: slab(w - 0.04, 0.02, d - 0.04), color: '#33291f', at: at(0, 0.03, 0), turn: [0, turn, 0] })
  return parts
}

/** Lifebuoy standing on its edge, painted in four bands, axis along x */
export function lifebuoy(at: Vec3, color = '#b4452f'): Part[] {
  return [0, 1, 2, 3].map((i) => ({
    shape: new THREE.TorusGeometry(0.3, 0.07, 10, 8, Math.PI / 2),
    color: i % 2 ? '#d9d6cc' : color,
    at,
    turn: [0, Math.PI / 2, (i * Math.PI) / 2 + 0.2] as Vec3,
  }))
}
