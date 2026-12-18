import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergeParts, rod, tube, type Part } from '../../room/geometry'
import { seededRandom } from '../../random'
import { meshesOf, plainGeometry } from '../creatures/models'

type Vec3 = [number, number, number]

/**
 * What the fishing boat carries that her model did not come with, in her own axes: keel on y = 0, bow towards +z.
 * A mast stepped on the wheelhouse roof with the riding light at its head, a heap of net and its floats on the
 * working deck aft, and the chain leading from her stem down into the water.
 */

/** The wheelhouse roof, and the head of the mast above it */
export const ROOF = 3.2
export const MASTHEAD = 5.75
/** The middle of the riding light's glass */
export const RIDING_LIGHT: Vec3 = [0, MASTHEAD + 0.12, 1.15]
/** The lamp that hangs inside the wheelhouse, by the one window that is lit */
export const CABIN_LAMP: Vec3 = [-0.35, 2.85, 1.2]
/** The boards of the working deck, and the middle of the heap of net on them */
export const DECK = 1.42
export const NET: Vec3 = [-0.35, DECK, -1.75]

const [WOOD, IRON, TWINE] = ['#4a3a2a', '#1a1b1e', '#1f2b26']
const FLOATS = ['#c2562a', '#d9d2bd', '#c2562a', '#b98a1e']

/** The mast, its crosstree, two stays to the roof and the lantern's iron cage at the head */
function mastParts(): Part[] {
  const [x, , z] = RIDING_LIGHT
  const tall = MASTHEAD - ROOF
  const stays = [-1, 1].map((side): Part => ({ shape: tube([[x, MASTHEAD - 0.5, z], [x + side * 0.85, ROOF + 0.05, z - 0.3]], 0.008, 4, 2), color: IRON }))
  return [
    { shape: rod(0.055, tall, 8, 0.035), color: WOOD, at: [x, ROOF + tall / 2, z] },
    { shape: rod(0.022, 1.1, 6), color: WOOD, at: [x, MASTHEAD - 0.5, z], turn: [0, 0, Math.PI / 2] },
    ...stays,
    { shape: rod(0.05, 0.03, 8), color: IRON, at: [x, MASTHEAD + 0.02, z] },
    { shape: rod(0.05, 0.03, 8, 0.015), color: IRON, at: [x, MASTHEAD + 0.235, z] },
  ]
}

/** A heap of net thrown down on the deck: a low dark mound, lumpy as a pile of twine is */
function netHeap(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const lump = 1 + 0.16 * Math.sin(x * 7 + 1) * Math.sin(z * 6) + 0.1 * Math.sin(x * 13 + z * 11)
    p.setXYZ(i, x * 0.8 * lump, y * 0.34 * lump, z * 0.62 * lump)
  }
  g.computeVertexNormals()
  return g
}

/** The net, the floats strewn over it and a string of them hung over the rail to dry */
export function netParts(): Part[] {
  const random = seededRandom(41)
  const [x, y, z] = NET
  const float = new THREE.SphereGeometry(0.085, 8, 6)
  const strewn = Array.from({ length: 9 }, (_, i): Part => {
    const [a, r] = [random() * Math.PI * 2, 0.15 + random() * 0.5]
    const [dx, dz] = [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.62]
    return { shape: float, color: FLOATS[i % FLOATS.length], at: [x + dx, y + 0.3 * Math.sqrt(Math.max(0, 1 - (r / 0.75) ** 2)) + 0.03, z + dz] }
  })
  // Along the port rail, each a hand lower than the line it hangs from
  const line: Vec3[] = Array.from({ length: 7 }, (_, i) => [-1.62 - 0.05 * Math.sin(i * 1.1), 1.72 - 0.07 * Math.sin((i / 6) * Math.PI), -2.6 + i * 0.36])
  const hung = line.slice(1, 6).map((at, i): Part => ({ shape: float, color: FLOATS[(i + 1) % FLOATS.length], at: [at[0] - 0.05, at[1] - 0.1, at[2]] }))
  return [{ shape: netHeap(), color: TWINE, at: [x, y, z] }, ...strewn, { shape: tube(line, 0.012, 4, 12), color: '#8a7a58' }, ...hung]
}

/** The chain from the stem, where it leaves the bow roller, to where it goes under */
export const chainParts = (): Part[] => [{ shape: tube([[0, 2.2, 3.72], [0, 1.35, 4.6], [0, 0.2, 6.2]], 0.02, 5, 8), color: IRON }]

export const fittingParts = (): Part[] => [...mastParts(), ...netParts(), ...chainParts()]

/** Position, normal and unwrapping only: what every piece must be to be joined */
function bare(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  Object.keys(shape.attributes).forEach((name) => !['position', 'normal', 'uv'].includes(name) && shape.deleteAttribute(name))
  shape.clearGroups()
  return shape
}

/**
 * The model's two meshes as plain geometry in her own axes, white where their pictures colour them; what is made
 * here rides along in the second, unwrapped off the picture (u = -1), which the weathered material (pierLook.ts)
 * reads as "show your own colour".
 */
export function boatGeometries(model: THREE.Object3D, fittings: Part[] = fittingParts()): THREE.BufferGeometry[] {
  const scanned = meshesOf(model).map((mesh) => {
    const g = bare(plainGeometry(mesh)).toNonIndexed()
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3))
    return g
  })
  const made = mergeParts(fittings)
  made.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(made.attributes.position.count * 2).fill(-1), 2))
  const last = scanned.length - 1
  return scanned.map((g, i) => (i === last ? mergeGeometries([g, made]) : g))
}

/**
 * What shines by itself: the riding light's glass and the wheelhouse lamp with the wall it lights behind the port
 * window. Colours above 1 are meant: they are drawn as they are, not lit.
 */
export function lightsGeometry(): THREE.BufferGeometry {
  const glass = new THREE.SphereGeometry(0.055, 10, 8).scale(1, 1.5, 1).translate(...RIDING_LIGHT)
  const bulb = new THREE.SphereGeometry(0.05, 8, 6).translate(...CABIN_LAMP)
  // The lit wall faces the window it is seen through
  const wall = new THREE.PlaneGeometry(1.5, 0.8).rotateY(-Math.PI / 2).translate(0.42, 2.72, 1.2)
  const tinted = ([shape, rgb]: [THREE.BufferGeometry, Vec3]) => {
    const g = shape.toNonIndexed()
    g.deleteAttribute('uv')
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => rgb[i % 3]), 3))
    return g
  }
  return mergeGeometries([[glass, [6, 5.2, 3.8]], [bulb, [5, 2.8, 1.1]], [wall, [0.62, 0.3, 0.1]]].map((pair) => tinted(pair as [THREE.BufferGeometry, Vec3])))
}
