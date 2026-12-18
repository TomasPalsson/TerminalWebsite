import * as THREE from 'three'
import { SOLID_UV } from './woodNeedles'

export type V3 = [number, number, number]

const tint = new THREE.Color()
const known = new Map<string, V3>()

/** A colour as the linear triple vertex colours are read in */
export function rgb(hex: string): V3 {
  let c = known.get(hex)
  if (!c) {
    tint.set(hex)
    c = [tint.r, tint.g, tint.b]
    known.set(hex, c)
  }
  return c
}

export const mixRgb = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
export const smooth = (lo: number, hi: number, v: number) => {
  const t = clamp01((v - lo) / (hi - lo))
  return t * t * (3 - 2 * t)
}

const hash3 = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise, 0..1 */
export function noise3(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [smooth(0, 1, x - i), smooth(0, 1, y - j), smooth(0, 1, z - k)]
  const edge = (dy: number, dz: number) => lerp(hash3(i, j + dy, k + dz), hash3(i + 1, j + dy, k + dz), u)
  return lerp(lerp(edge(0, 0), edge(1, 0), v), lerp(edge(0, 1), edge(1, 1), v), w)
}

/** Vertices, colours and triangles gathered by hand, so every part of a tree can share one skin */
export class MeshBuilder {
  readonly pos: number[] = []
  readonly col: number[] = []
  readonly idx: number[] = []
  readonly uv: number[] = []
  /** Snow vertices remember the spot on the bough they lie down to when the load is shaken off */
  readonly snow: number[] = []

  vert(p: V3, c: V3, spine?: V3, uv: [number, number] = SOLID_UV): number {
    const i = this.pos.length / 3
    this.pos.push(p[0], p[1], p[2])
    this.col.push(c[0], c[1], c[2])
    this.uv.push(uv[0], uv[1])
    this.snow.push(spine?.[0] ?? 0, spine?.[1] ?? 0, spine?.[2] ?? 0, spine ? 1 : 0)
    return i
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d)
  }

  /** Takes in a finished geometry (positions, colours, index) as it is */
  append(g: THREE.BufferGeometry): void {
    const { position, color } = g.attributes
    const base = this.pos.length / 3
    for (let i = 0; i < position.count; i++) {
      this.pos.push(position.getX(i), position.getY(i), position.getZ(i))
      this.col.push(color.getX(i), color.getY(i), color.getZ(i))
      this.snow.push(0, 0, 0, 0)
      this.uv.push(SOLID_UV[0], SOLID_UV[1])
    }
    const index = g.index
    if (index) for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i))
  }

  build(withSnow = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    if (withSnow) g.setAttribute('aSnow', new THREE.Float32BufferAttribute(this.snow, 4))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}

export type Shade = (ring: number, k: number) => V3

/** A skin round a line of points, thick as `radii` say. Ring vertex 0 is the one facing up, where frost settles. */
export function sweep(b: MeshBuilder, pts: V3[], radii: number[], sides: number, shade: Shade): void {
  const [t, n, bi, p] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const prev = new THREE.Vector3()
  const rings: number[][] = []
  pts.forEach((pt, i) => {
    const [a, c] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
    t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize()
    if (i === 0) n.set(0, 1, 0)
    else n.copy(prev)
    n.addScaledVector(t, -n.dot(t))
    if (n.lengthSq() < 1e-4) n.set(1, 0, 0).addScaledVector(t, -t.x)
    n.normalize()
    prev.copy(n)
    bi.crossVectors(t, n)
    rings.push(
      Array.from({ length: sides }, (_, k) => {
        const a2 = (k / sides) * Math.PI * 2
        p.copy(n).multiplyScalar(Math.cos(a2)).addScaledVector(bi, Math.sin(a2)).multiplyScalar(radii[i])
        return b.vert([pt[0] + p.x, pt[1] + p.y, pt[2] + p.z], shade(i, k))
      })
    )
  })
  for (let i = 0; i < rings.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides
      b.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2])
    }
}

export type Ring = { r: number; y: number; c: V3 }

/** Rings of a solid of revolution about the y axis, bottom to top; `wobble` makes the outline uneven. r = 0 closes it. */
export function revolve(b: MeshBuilder, rings: Ring[], sides: number, at: V3 = [0, 0, 0], wobble: (a: number, ring: number) => number = () => 1): void {
  const made = rings.map((ring, i) =>
    ring.r <= 0
      ? [b.vert([at[0], at[1] + ring.y, at[2]], ring.c)]
      : Array.from({ length: sides }, (_, k) => {
          const a = (k / sides) * Math.PI * 2
          const r = ring.r * wobble(a, i)
          return b.vert([at[0] + Math.cos(a) * r, at[1] + ring.y, at[2] + Math.sin(a) * r], ring.c)
        })
  )
  for (let i = 0; i < made.length - 1; i++)
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides
      const [lo, hi] = [made[i], made[i + 1]]
      if (hi.length === 1) b.tri(lo[k], hi[0], lo[k2])
      else if (lo.length === 1) b.tri(lo[0], hi[k2], hi[k])
      else b.quad(lo[k], hi[k], hi[k2], lo[k2])
    }
}

const SNOW = rgb('#e2ebf6')
const SHADE = rgb('#bccbe0')

/** Lays snow on everything that faces up: colours it, and swells it a little so it stands proud of the wood */
export function snowOnTop(g: THREE.BufferGeometry, threshold = 0.45, thick = 0.04, seed = 0): THREE.BufferGeometry {
  const { position: pos, normal, color } = g.attributes
  const want: V3[] = []
  for (let i = 0; i < pos.count; i++) {
    const patchy = (noise3(pos.getX(i) * 3 + seed, pos.getY(i) * 3, pos.getZ(i) * 3) - 0.5) * 0.3
    const s = smooth(threshold, threshold + 0.22, normal.getY(i) + patchy)
    const c = mixRgb([color.getX(i), color.getY(i), color.getZ(i)], mixRgb(SHADE, SNOW, smooth(0.6, 1, normal.getY(i))), s)
    color.setXYZ(i, ...c)
    want.push([normal.getX(i) * s * thick, normal.getY(i) * s * thick, normal.getZ(i) * s * thick])
  }
  want.forEach((d, i) => pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + d[1], pos.getZ(i) + d[2]))
  g.computeVertexNormals()
  return g
}

/** Moves a geometry to a spot: turn about y, then tip, then place */
export function placed(g: THREE.BufferGeometry, at: V3, yaw = 0, pitch = 0, scale: V3 = [1, 1, 1]): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, pitch, 'YXZ')), new THREE.Vector3(...scale))
  return g.applyMatrix4(m)
}

/**
 * Bends the normals of loose foliage towards "up and away from the trunk", so a few flat sprays shade as one round crown
 * instead of as separate plates. `from` is the first foliage vertex.
 */
export function softenFoliage(g: THREE.BufferGeometry, from: number, axis: (y: number) => [number, number], round = 0.5): THREE.BufferGeometry {
  const { position, normal } = g.attributes
  const n = new THREE.Vector3()
  const out = new THREE.Vector3()
  for (let i = from; i < position.count; i++) {
    const y = position.getY(i)
    const [ax, az] = axis(y)
    n.set(normal.getX(i), normal.getY(i), normal.getZ(i))
    if (n.y < 0) n.negate()
    out.set(position.getX(i) - ax, 0.35, position.getZ(i) - az).normalize()
    n.multiplyScalar(1 - round).addScaledVector(out, round).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  return g
}
