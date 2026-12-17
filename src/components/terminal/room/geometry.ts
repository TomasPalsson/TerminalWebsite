import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Vec3 = [number, number, number]

/** One piece of a built object; pieces that share a material are merged into a single draw call */
export type Part = { shape: THREE.BufferGeometry; color?: string; at?: Vec3; turn?: Vec3 }

/** Texture repeats per metre on merged objects */
const UV_DENSITY = 4

/** Maps textures by the direction each face points, so grain keeps one size whatever the piece */
function projectUvs(geometry: THREE.BufferGeometry) {
  const { position, normal } = geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    const [u, v] =
      ny >= nx && ny >= nz ? [position.getX(i), position.getZ(i)] : nx >= nz ? [position.getZ(i), position.getY(i)] : [position.getX(i), position.getY(i)]
    uv.set([u * UV_DENSITY, v * UV_DENSITY], i * 2)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

/** Bakes placement and colour into the vertices and merges the pieces into one geometry */
export function mergeParts(parts: Part[]): THREE.BufferGeometry {
  const color = new THREE.Color()
  const placed = parts.map(({ shape, color: tint = '#ffffff', at = [0, 0, 0], turn = [0, 0, 0] }) => {
    const g = shape.index ? shape.toNonIndexed() : shape.clone()
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at))
    Object.keys(g.attributes).forEach((name) => name !== 'position' && name !== 'normal' && g.deleteAttribute(name))
    g.clearGroups()
    const rgb = color.set(tint).toArray()
    const tints = new Float32Array(g.attributes.position.count * 3).map((_, i) => rgb[i % 3])
    g.setAttribute('color', new THREE.BufferAttribute(tints, 3))
    return g
  })
  const merged = mergeGeometries(placed)
  projectUvs(merged)
  return merged
}

/** Box with softened edges: sharp ones never catch the light */
export function box(w: number, h: number, d: number, radius = 0.003): THREE.BufferGeometry {
  // Nobody can see the edges of slots and sockets, and there are hundreds
  if (radius < 0.0015) return new THREE.BoxGeometry(w, h, d)
  return new RoundedBoxGeometry(w, h, d, radius > 0.004 ? 2 : 1, Math.min(radius, w / 2.01, h / 2.01, d / 2.01))
}

export const rod = (radius: number, length: number, sides = 24, top = radius) => new THREE.CylinderGeometry(top, radius, length, sides)

/** Solid of revolution from [radius, height] pairs, bottom to top */
export const lathe = (profile: [number, number][], sides = 40) =>
  toCreasedNormals(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides), 0.7)

/** A cable or bent pipe through the given points */
export const tube = (points: Vec3[], radius: number, sides = 8, segments = points.length * 8) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, radius, sides)

/** A rounded rectangle at depth z; `x` and `y` shift its centre */
export type Ring = { z: number; w: number; h: number; r: number; x?: number; y?: number }

const CORNER_STEPS = 5

function ringPoints({ z, w, h, r, x = 0, y = 0 }: Ring): Vec3[] {
  const corners: [number, number, number][] = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]
  return corners.flatMap(([sx, sy, quarter]) =>
    Array.from({ length: CORNER_STEPS }, (_, i): Vec3 => {
      const a = (quarter + i / (CORNER_STEPS - 1)) * (Math.PI / 2)
      return [x + sx * (w / 2 - r) + Math.cos(a) * r, y + sy * (h / 2 - r) + Math.sin(a) * r, z]
    })
  )
}

/** Skin stretched over rounded rectangles, front to back: how moulded plastic cases are shaped. `caps` closes the ends. */
export function loft(rings: Ring[], caps: { front?: boolean; back?: boolean } = {}, crease = 0.5): THREE.BufferGeometry {
  const perRing = CORNER_STEPS * 4
  const positions = rings.flatMap((ring) => ringPoints(ring).flat())
  const index: number[] = []
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < perRing; i++) {
      const a = r * perRing + i
      const b = r * perRing + ((i + 1) % perRing)
      index.push(a, a + perRing, b, b, a + perRing, b + perRing)
    }
  }
  const cap = (ringIndex: number, flip: boolean) => {
    const start = ringIndex * perRing
    for (let i = 1; i < perRing - 1; i++) index.push(start, start + (flip ? i + 1 : i), start + (flip ? i : i + 1))
  }
  if (caps.front) cap(0, false)
  if (caps.back) cap(rings.length - 1, true)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  return toCreasedNormals(g, crease)
}

let grain: THREE.CanvasTexture | null = null

/** Fine speckle used as a bump map: the pebbled skin of moulded plastic and powder coat */
export function grainTexture(): THREE.CanvasTexture {
  if (grain) return grain
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = 110 + ((Math.imul(i ^ (i >>> 7), 0x9e3779b1) >>> 24) * 90) / 255
    pixels.data.set([v, v, v, 255], i * 4)
  }
  ctx.putImageData(pixels, 0, 0)
  grain = new THREE.CanvasTexture(canvas)
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.repeat.set(3, 3)
  grain.anisotropy = 8
  return grain
}
