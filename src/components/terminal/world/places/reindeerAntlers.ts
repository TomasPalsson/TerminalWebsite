import * as THREE from 'three'

/**
 * Antlers are what makes a reindeer a reindeer at a distance, and the model's are too slight to be seen there. So
 * they are taken off it, by finding the pieces of mesh that begin above the brow and reach the very top and drawing
 * them in to nothing, and a pair is grown here in their place: a beam that sweeps back from the head, up, and
 * forward again at the top, with a brow tine out over the face and points off the back and the top. A bull's are
 * tall and heavy, a cow's slimmer with fewer points, a calf's a pair of spikes.
 */

/** A piece counts as antler when it starts above this share of the animal's height and ends above the other */
const STARTS = 0.62
const ENDS = 0.9

/** For every vertex, the number of the piece of mesh it belongs to: vertices joined by triangles share one */
function pieces(geometry: THREE.BufferGeometry): Int32Array {
  const count = geometry.attributes.position.count
  const parent = Int32Array.from({ length: count }, (_, i) => i)
  const find = (a: number) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]]
    return a
  }
  const index = geometry.index
  if (index) for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) parent[find(index.getX(i + k))] = find(index.getX(i))
  return parent.map((_, i) => find(i))
}

/** The vertices that are antler, as lists by side: [those at x > 0, those at x < 0] */
export function antlerVertices(geometry: THREE.BufferGeometry): [number[], number[]] {
  const position = geometry.attributes.position
  const piece = pieces(geometry)
  let [low, high] = [Infinity, -Infinity]
  const span = new Map<number, [number, number]>()
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i)
    low = Math.min(low, y)
    high = Math.max(high, y)
    const s = span.get(piece[i])
    if (s) [s[0], s[1]] = [Math.min(s[0], y), Math.max(s[1], y)]
    else span.set(piece[i], [y, y])
  }
  const sides: [number[], number[]] = [[], []]
  for (let i = 0; i < position.count; i++) {
    const [from, to] = span.get(piece[i]) as [number, number]
    if (from > low + (high - low) * STARTS && to > low + (high - low) * ENDS) sides[position.getX(i) > 0 ? 0 : 1].push(i)
  }
  return sides
}

const [ROOT, POINT] = [new THREE.Vector3(), new THREE.Vector3()]

/**
 * A copy of the animal's mesh with its antlers `size` times as big, drawn in towards where each grows from the head.
 * 0 leaves none. The copy shares everything but its positions with the mesh it was made from.
 */
export function antlered(geometry: THREE.BufferGeometry, size: number): THREE.BufferGeometry {
  const made = geometry.clone()
  const position = made.attributes.position
  for (const side of antlerVertices(made)) {
    if (side.length === 0) continue
    // An antler grows from its lowest few points
    const lowest = [...side].sort((a, b) => position.getY(a) - position.getY(b)).slice(0, Math.max(1, Math.round(side.length * 0.04)))
    ROOT.set(0, 0, 0)
    for (const i of lowest) ROOT.addScaledVector(POINT.fromBufferAttribute(position, i), 1 / lowest.length)
    for (const i of side) {
      position.setXYZ(i, ROOT.x + (position.getX(i) - ROOT.x) * size, ROOT.y + (position.getY(i) - ROOT.y) * size, ROOT.z + (position.getZ(i) - ROOT.z) * size)
    }
  }
  position.needsUpdate = true
  return made
}

type P = [number, number, number]

/** A grown bull's antler stands this far above his head, metres, and is this thick at the root */
export const TALL = 0.74
const THICK = 0.03
/** The right-hand beam from the head up, in antler heights: x outward, y up, z towards the nose */
const BEAM: P[] = [[0, 0, 0], [0.06, 0.14, -0.13], [0.2, 0.4, -0.3], [0.35, 0.7, -0.27], [0.43, 0.92, -0.1], [0.44, 1, 0.12]]
/** A tine: how far up the beam it leaves, the way it goes, where it ends, and the least antler that grows it */
type Tine = { at: number; via: P; to: P; grown: number }
const TINES: Tine[] = [
  // The brow tine, out over the face, and the bez above it
  { at: 0.05, via: [0.0, 0.07, 0.2], to: [-0.03, 0.13, 0.44], grown: 0.35 },
  { at: 0.05, via: [0.0, 0.1, 0.2], to: [0.0, 0.27, 0.36], grown: 0.8 },
  { at: 0.18, via: [0.12, 0.2, 0.06], to: [0.17, 0.34, 0.3], grown: 0.8 },
  // A point off the back of the beam, and those of the top
  { at: 0.5, via: [0.25, 0.56, -0.38], to: [0.27, 0.66, -0.5], grown: 0.5 },
  { at: 0.72, via: [0.36, 0.86, -0.3], to: [0.37, 1.02, -0.36], grown: 0.35 },
  { at: 0.87, via: [0.45, 1.02, -0.14], to: [0.48, 1.16, -0.12], grown: 0.8 },
]
/** Faces round a beam, and rings along a beam and along a tine */
const ROUND = 5
const [BEAM_RINGS, TINE_RINGS] = [9, 3]

type Shape = { positions: number[]; normals: number[]; index: number[] }
const [AT, OUT] = [new THREE.Vector3(), new THREE.Vector3()]

/** A tapering tube along a curve, added to the shape; `side` −1 makes it the left antler's, mirrored */
function tube(shape: Shape, curve: THREE.Curve<THREE.Vector3>, rings: number, thick: number, thin: number, side: number) {
  const frames = curve.computeFrenetFrames(rings, false)
  const first = shape.positions.length / 3
  for (let ring = 0; ring <= rings; ring++) {
    const along = ring / rings
    curve.getPoint(along, AT)
    const radius = thick + (thin - thick) * along
    for (let k = 0; k < ROUND; k++) {
      const a = (k / ROUND) * Math.PI * 2
      OUT.copy(frames.normals[ring]).multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[ring], Math.sin(a))
      shape.positions.push(side * (AT.x + OUT.x * radius), AT.y + OUT.y * radius, AT.z + OUT.z * radius)
      shape.normals.push(side * OUT.x, OUT.y, OUT.z)
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let k = 0; k < ROUND; k++) {
      const [a, b] = [first + ring * ROUND + k, first + ring * ROUND + ((k + 1) % ROUND)]
      const [c, d] = [a + ROUND, b + ROUND]
      // Mirroring turns a triangle inside out, so the left antler's are wound the other way
      if (side > 0) shape.index.push(a, b, c, b, d, c)
      else shape.index.push(a, c, b, b, c, d)
    }
  }
}

/** One antler of the pair, growing from `gap` to one side of the middle */
function antler(shape: Shape, size: number, gap: number, side: number) {
  const tall = TALL * size
  // A slight antler is thinner for its length than a heavy one, as a cow's is beside a bull's
  const thick = THICK * (0.35 + 0.65 * size) * (0.55 + 0.45 * size)
  const point = ([x, y, z]: P) => new THREE.Vector3(gap + x * tall, y * tall, z * tall)
  const beam = new THREE.CatmullRomCurve3(BEAM.map(point))
  tube(shape, beam, BEAM_RINGS, thick, thick * 0.3, side)
  for (const tine of TINES) {
    if (size < tine.grown) continue
    const from = beam.getPoint(tine.at)
    const girth = thick * (1 - 0.6 * tine.at) * 0.75
    tube(shape, new THREE.CatmullRomCurve3([from, point(tine.via), point(tine.to)]), TINE_RINGS, girth, girth * 0.22, side)
  }
}

/**
 * A pair of antlers `size` times a grown bull's, standing on a head whose two roots are `gap` either side of the
 * middle: x across the head, y up, z towards the nose, metres. Nothing at size 0.
 */
export function antlers(size: number, gap: number): THREE.BufferGeometry | null {
  if (size <= 0) return null
  const shape: Shape = { positions: [], normals: [], index: [] }
  antler(shape, size, gap, 1)
  antler(shape, size, gap, -1)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape.positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(shape.normals, 3))
  geometry.setIndex(shape.index)
  return geometry
}

/**
 * The animal's skin and its antlers as one shape, so that the two are one draw call. `crown` must already lie in the
 * skin's own space as it was bound; it is tied wholly to bone number `bone`, and `aBone` says of every corner
 * whether it is antler (1) or hide (0). A baked skin is packed as whole numbers: the copy is plain floats.
 */
export function crowned(skin: THREE.BufferGeometry, crown: THREE.BufferGeometry | null, bone: number): THREE.BufferGeometry {
  const [hide, horn] = [skin.attributes.position.count, crown?.attributes.position.count ?? 0]
  const made = new THREE.BufferGeometry()
  for (const [name, from] of Object.entries(skin.attributes)) {
    const size = from.itemSize
    const to = new THREE.BufferAttribute(name === 'skinIndex' ? new Uint16Array((hide + horn) * size) : new Float32Array((hide + horn) * size), size)
    const own = crown?.attributes[name]
    for (let k = 0; k < size; k++) {
      for (let i = 0; i < hide; i++) to.setComponent(i, k, from.getComponent(i, k))
      for (let i = 0; own && i < horn; i++) to.setComponent(hide + i, k, own.getComponent(i, k))
    }
    made.setAttribute(name, to)
  }
  const flag = new Float32Array(hide + horn).fill(1, hide)
  made.setAttribute('aBone', new THREE.BufferAttribute(flag, 1))
  for (let i = hide; i < hide + horn; i++) {
    made.attributes.skinIndex?.setX(i, bone)
    made.attributes.skinWeight?.setX(i, 1)
  }
  const index = skin.index ? Array.from(skin.index.array) : Array.from({ length: hide }, (_, i) => i)
  for (const i of crown?.index?.array ?? []) index.push(hide + i)
  made.setIndex(index)
  return made
}
