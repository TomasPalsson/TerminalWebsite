import * as THREE from 'three'
import type { Part } from '../../room/geometry'
import { mergeDressed, sawn, type Look } from './farmSurface'

type Vec3 = [number, number, number]

/**
 * What the lighthouse and the hot spring are made of besides the farm's surfaces (farmSurface.ts), numbered well
 * clear of those. The shader (stoneLook.ts) reads the number from `aLook.z`.
 * rock: a photographed rock that brings its own picture. plaster: painted render on a wall, weathered.
 * room: a lit window, the room behind it painted in light. cloth: towelling. iron: cast or forged, rusting.
 */
export const KIND = { rock: 20, plaster: 21, room: 22, cloth: 23, iron: 24 } as const
export type Kind = keyof typeof KIND

/** Says these parts are one of the surfaces above */
export function kind<T extends Part | Part[]>(name: Kind, parts: T): T {
  ;[parts].flat().forEach((p) => {
    Object.assign(p.shape.userData, { kind: name, look: 'plain' })
  })
  return parts
}

/** What a part with nothing said about it is taken for: timber if it is brown, sawn if it is a box; else stone or snow */
function guessed({ shape, color = '#ffffff' }: Part): Look {
  const hex = parseInt(color.slice(1), 16)
  const [r, g, b] = [hex >> 16, (hex >> 8) & 255, hex & 255]
  if (r < b * 1.25 || g < b) return 'plain'
  if (shape.type === 'BoxGeometry') sawn(shape)
  return 'wood'
}

/**
 * Many parts as one geometry, as the farm's `mergeDressed` makes it, with the surfaces above written in and `aCoat`
 * added: x how much a corner glows by itself, y how much snow lies on it, z how wet it is. The last two are left
 * for the place to fill in, which knows where its water is.
 */
export function mergeKinds(parts: Part[]): THREE.BufferGeometry {
  parts.forEach((part) => {
    part.shape.userData.look ??= guessed(part)
  })
  const merged = mergeDressed(parts)
  const look = merged.attributes.aLook
  const coat = new Float32Array(look.count * 3)
  let base = 0
  for (const { shape } of parts) {
    const count = shape.index ? shape.index.count : shape.attributes.position.count
    const { kind: name, self = 0 } = shape.userData as { kind?: Kind; self?: number }
    const uv = shape.attributes.uv
    for (let i = 0; i < count; i++) {
      const from = shape.index ? shape.index.getX(i) : i
      if (name) look.setXYZ(base + i, uv ? uv.getX(from) : 0, uv ? uv.getY(from) : 0, KIND[name])
      coat[(base + i) * 3] = self
    }
    base += count
  }
  merged.setAttribute('aCoat', new THREE.BufferAttribute(coat, 3))
  return merged
}

const [SIZE, MIDDLE] = [new THREE.Vector3(), new THREE.Vector3()]
const [A, B, M, NA, NB] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3())
const ROUNDED = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>()

/**
 * Each triangle made four, the new corners pushed out to where a rounded stone would have them (towards the
 * tangent plane at either end of their edge), so that a rock as big as a car does not show the flats it was thinned to.
 */
export function rounded(from: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, normal, uv } = from.attributes
  const [pos, nor, uvs] = [position, normal, uv].map((a) => Array.from(a.array as Float32Array))
  const halves = new Map<number, number>()
  const half = (i: number, j: number): number => {
    const key = Math.min(i, j) * position.count + Math.max(i, j)
    const known = halves.get(key)
    if (known !== undefined) return known
    A.fromBufferAttribute(position, i)
    B.fromBufferAttribute(position, j)
    NA.fromBufferAttribute(normal, i)
    NB.fromBufferAttribute(normal, j)
    M.addVectors(A, B).multiplyScalar(0.5)
    const [da, db] = [A.sub(M).dot(NA), B.sub(M).dot(NB)]
    // Halfway along a chord, a ball's skin lies a quarter of the way to each of the two planes
    M.addScaledVector(NA, da * 0.25).addScaledVector(NB, db * 0.25)
    pos.push(M.x, M.y, M.z)
    nor.push(...NA.add(NB).normalize().toArray())
    uvs.push((uv.getX(i) + uv.getX(j)) / 2, (uv.getY(i) + uv.getY(j)) / 2)
    halves.set(key, pos.length / 3 - 1)
    return pos.length / 3 - 1
  }
  const corners = from.index ? Array.from(from.index.array) : Array.from({ length: position.count }, (_, i) => i)
  const index: number[] = []
  for (let t = 0; t < corners.length; t += 3) {
    const [i, j, k] = [corners[t], corners[t + 1], corners[t + 2]]
    const [ij, jk, ki] = [half(i, j), half(j, k), half(k, i)]
    index.push(i, ij, ki, ij, j, jk, ki, jk, k, ij, jk, ki)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeBoundingBox()
  return g
}

/**
 * One of the scanned rocks (rocks.glb, as woodStones' `unitShapes` gives them) pressed into the box a lump made in
 * code would fill: half its width, height and depth, its middle at the origin. It keeps its own unwrapping.
 * `fine` is for the big ones seen from close by.
 */
export function rock(shapes: THREE.BufferGeometry[], which: number, [hx, hy, hz]: Vec3, fine = false): THREE.BufferGeometry {
  let from = shapes[Math.abs(Math.floor(which)) % shapes.length]
  if (fine) from = ROUNDED.get(from) ?? (ROUNDED.set(from, rounded(from)).get(from) as THREE.BufferGeometry)
  if (!from.boundingBox) from.computeBoundingBox()
  const box = from.boundingBox as THREE.Box3
  const [size, middle] = [box.getSize(SIZE), box.getCenter(MIDDLE)]
  const g = from.clone().translate(-middle.x, -middle.y, -middle.z).scale((2 * hx) / size.x, (2 * hy) / size.y, (2 * hz) / size.z)
  // A copy shares its notes with what it was copied from
  g.userData = { kind: 'rock', look: 'plain' }
  return g
}

/** The rocks' two pictures, as rocks.glb carries them */
export function rockPictures(model: THREE.Object3D): { color: THREE.Texture; lean: THREE.Texture } {
  let found: THREE.MeshStandardMaterial | undefined
  model.traverse((o) => {
    found ??= (o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.MeshStandardMaterial) : undefined
  })
  return { color: found?.map as THREE.Texture, lean: found?.normalMap as THREE.Texture }
}

/** Says how much these parts glow by themselves, whatever they are made of */
export function glowing<T extends Part | Part[]>(self: number, parts: T): T {
  ;[parts].flat().forEach((p) => {
    p.shape.userData.self = self
  })
  return parts
}
