import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Part } from '../../room/geometry'

/**
 * What each part of the farm is made of, and where on its photograph each corner lies. The shader (farmMaterial.ts)
 * reads it from `aLook`: x and y the place on the picture, in copies of it, z the number below.
 * plain: snow, stone and turf, told apart by colour and looked up from three sides. wood: bare timber, the grain along
 * the piece. paint: painted boards, the paint peeling. hay: a rolled bale. smooth: ice, glass and iron.
 * The cabin and the campfire (dressLook.ts) add: bark, a log's skin; end, where it was sawn through, in rings;
 * scan, a photographed thing that brings its own picture.
 */
export const LOOK = { plain: 0, wood: 1, paint: 2, hay: 3, smooth: 4, bark: 5, end: 6, scan: 7 } as const
export type Look = keyof typeof LOOK

/** Metres one copy of the wood picture covers */
const WOOD_COVER = 0.6
/** Metres of a bale's length one copy of the hay picture covers; round the bale it goes exactly twice */
const HAY_COVER = 1.3

/** Says what these parts are made of, where their colour would not tell */
export function made<T extends Part | Part[]>(look: Look, parts: T): T {
  ;[parts].flat().forEach((p) => {
    p.shape.userData.look = look
  })
  return parts
}

/** Marks a shape as sawn square, so that its grain is laid along its longest side */
export function sawn<T extends THREE.BufferGeometry>(shape: T): T {
  shape.userData.sawn = true
  return shape
}

const TINT = new THREE.Color()

/** What a part is made of: what it was said to be, or else what its colour says */
export function lookOf({ shape, color = '#ffffff' }: Part): Look {
  if (shape.userData.look) return shape.userData.look as Look
  const hex = parseInt(color.slice(1), 16)
  const shades = [hex >> 16, (hex >> 8) & 255, hex & 255].map((v) => v / 255)
  const [low, high] = [Math.min(...shades), Math.max(...shades)]
  // Snow is white, stone and the dark indoors are grey; whatever has some brown in it is timber
  return low > 0.6 || high - low < 0.03 ? 'plain' : 'wood'
}

const SIZE = new THREE.Vector3()

/** A sawn piece: the grain runs along its longest side, on every face but the ends */
function unwrapSawn(g: THREE.BufferGeometry, out: Float32Array, shift: number) {
  const [pos, nor] = [g.attributes.position, g.attributes.normal]
  g.computeBoundingBox()
  const size = g.boundingBox!.getSize(SIZE).toArray()
  const long = size.indexOf(Math.max(...size))
  const [a, b] = [0, 1, 2].filter((k) => k !== long)
  for (let i = 0; i < pos.count; i++) {
    const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))]
    const end = n[long] > n[a] && n[long] > n[b]
    const across = end || n[a] > n[b] ? b : a
    const along = end ? a : long
    out[i * 3] = pos.getComponent(i, across) / WOOD_COVER + shift
    out[i * 3 + 1] = pos.getComponent(i, along) / WOOD_COVER + shift * 1.7
  }
}

/** Angles of a triangle's three corners about the y axis, without the jump where the circle closes; a corner on the axis takes its neighbours' */
function anglesOf(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): number[] {
  const corners = [0, 1, 2].map((k) => ({ r: Math.hypot(pos.getX(i + k), pos.getZ(i + k)), a: Math.atan2(pos.getZ(i + k), pos.getX(i + k)) }))
  const off = corners.filter((c) => c.r > 1e-4)
  if (!off.length) return [0, 0, 0]
  const first = off[0].a
  const near = (a: number) => a - Math.round((a - first) / (Math.PI * 2)) * Math.PI * 2
  const mean = off.reduce((sum, c) => sum + near(c.a), 0) / off.length
  return corners.map((c) => (c.r > 1e-4 ? near(c.a) : mean))
}

/**
 * Something turned about its own y axis. Timber: the grain runs up the side, and the ends show rings.
 * Hay: the stalks run round the roll, and on the ends they go on round, as they were wound.
 */
function unwrapTurned(g: THREE.BufferGeometry, out: Float32Array, hay: boolean, shift: number) {
  const [pos, nor] = [g.attributes.position, g.attributes.normal]
  let radius = 0
  for (let i = 0; i < pos.count; i++) radius = Math.max(radius, Math.hypot(pos.getX(i), pos.getZ(i)))
  for (let i = 0; i < pos.count; i += 3) {
    const angles = anglesOf(pos, i)
    for (let k = 0; k < 3; k++) {
      const [j, y] = [i + k, pos.getY(i + k)]
      const inwards = radius - Math.hypot(pos.getX(j), pos.getZ(j))
      const cap = Math.abs(nor.getY(j)) > 0.7
      if (hay) {
        out[j * 3] = (y + Math.sign(y) * (cap ? inwards : 0)) / HAY_COVER + shift
        out[j * 3 + 1] = angles[k] / Math.PI
      } else {
        out[j * 3] = (cap ? inwards : angles[k] * radius) / WOOD_COVER + shift
        out[j * 3 + 1] = (cap ? angles[k] * radius : y) / WOOD_COVER + shift * 1.7
      }
    }
  }
}

/** One part, with no shared corners, in its own space still, and `aLook` written on it */
export function dressed(part: Part, shift = 0): THREE.BufferGeometry {
  const g = part.shape.index ? part.shape.toNonIndexed() : part.shape.clone()
  const look = lookOf(part)
  const out = new Float32Array(g.attributes.position.count * 3)
  if (look === 'hay') unwrapTurned(g, out, true, shift)
  else if (look === 'wood' || look === 'paint' || look === 'bark' || look === 'end') {
    if (part.shape.userData.sawn) unwrapSawn(g, out, shift)
    else unwrapTurned(g, out, false, shift)
  }
  for (let i = 0; i < out.length; i += 3) out[i + 2] = LOOK[look]
  g.setAttribute('aLook', new THREE.BufferAttribute(out, 3))
  return g
}

const [TURN, MOVE] = [new THREE.Euler(), new THREE.Matrix4()]

/** Many parts as one geometry: position, normal, colour, and what each is made of. No two boards get the same stretch of grain. */
export function mergeDressed(parts: Part[]): THREE.BufferGeometry {
  const placed = parts.map((part, index) => {
    const g = dressed(part, (index * 0.618) % 1)
    const { color = '#ffffff', at = [0, 0, 0], turn = [0, 0, 0] } = part
    g.applyMatrix4(MOVE.makeRotationFromEuler(TURN.set(...turn)).setPosition(...at))
    Object.keys(g.attributes).forEach((name) => !['position', 'normal', 'aLook'].includes(name) && g.deleteAttribute(name))
    g.clearGroups()
    const rgb = TINT.set(color).toArray()
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => rgb[i % 3]), 3))
    return g
  })
  return mergeGeometries(placed)
}

/** Something grown rather than built (the turf): all of it plain */
export function plainLook(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3))
  return g
}
