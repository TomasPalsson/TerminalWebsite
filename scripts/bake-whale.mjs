/**
 * Turns Sketchfab's "Game-ready Humpback Whale" (Allie2k, CC-BY, da07e3ff73914ff28d2b8cf9da794036, the 2k .glb)
 * into public/models/whale.glb, laid out the way world/places/whaleMaterial.ts bends it:
 * nose at +z, back at +y, metres, tail at z = -5.95 and nose at z = 6.6, the body's middle on y = 0, and a
 * _FLIP attribute that is ±1 on the flippers (sign = side) and fades to 0 where they meet the body.
 *
 *   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
 *   node scripts/bake-whale.mjs <downloaded.glb> public/models/whale.glb
 *
 * Prints where the flippers join the body: that is SHOULDER in whaleMaterial.ts.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { clearNodeTransform, flatten, prune, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const [TAIL, NOSE] = [-5.95, 6.6]
const ABOVE_FLIPPERS = 0.25 // m above the body's middle: nothing there is flipper
const BLEND = 0.6 // m over which a flipper fades into the body

const smooth = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}

/** Moves the model into whale space: scaled, centred on the body, nose forward */
function place(points) {
  const zs = points.map((p) => p[2])
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)]
  const scale = (NOSE - TAIL) / (z1 - z0)
  // The middle of the body: top and bottom of a thin strip along the spine, around the widest part
  const strip = points.filter((p) => Math.abs(p[0]) * scale < 0.4 && ((p[2] - z0) * scale + TAIL) > 1 && ((p[2] - z0) * scale + TAIL) < 3)
  const ys = strip.map((p) => p[1])
  const middle = (Math.min(...ys) + Math.max(...ys)) / 2
  return { scale, move: (p) => [p[0] * scale, (p[1] - middle) * scale, (p[2] - z0) * scale + TAIL] }
}

/** How far the body reaches sideways at each 25 cm along it, measured on the back where there are no flippers */
function bodyWidth(points) {
  const width = new Map()
  for (const [x, y, z] of points) {
    if (y < ABOVE_FLIPPERS) continue
    const k = Math.round(z * 4)
    width.set(k, Math.max(width.get(k) ?? 0, Math.abs(x)))
  }
  return (z) => {
    const k = Math.round(z * 4)
    return Math.max(width.get(k - 1) ?? 0, width.get(k) ?? 0, width.get(k + 1) ?? 0)
  }
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2])
await doc.transform(flatten())
for (const node of doc.getRoot().listNodes()) if (node.getMesh()) clearNodeTransform(node)

const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0]
const position = prim.getAttribute('POSITION')
const count = position.getCount()
const raw = Array.from({ length: count }, (_, i) => position.getElement(i, []))
const { move } = place(raw)
const points = raw.map(move)
points.forEach((p, i) => position.setElement(i, p))
// Uniform scale and a shift: normals and tangents keep their directions

const width = bodyWidth(points)
const flip = new Float32Array(count)
let root = [0, 0, 0, 0]
points.forEach(([x, y, z], i) => {
  if (y >= ABOVE_FLIPPERS) return
  const out = smooth(width(z), width(z) + BLEND, Math.abs(x))
  flip[i] = Math.sign(x) * out
  // Where a flipper starts: just past the blend, averaged
  if (out > 0.02 && out < 0.3 && x > 0) root = [root[0] + x, root[1] + y, root[2] + z, root[3] + 1]
})
prim.setAttribute('_FLIP', doc.createAccessor('flip').setType('SCALAR').setArray(flip).setBuffer(position.getBuffer()))

await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], quality: 80, slots: /^baseColor/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80, slots: /^normal/ }),
  // No meshopt: its quantizing moves positions into a node transform, and the whale's shader bends raw positions
  prune({ keepAttributes: true })
)
await writeFile(process.argv[3], await io.writeBinary(doc))

const zs = points.map((p) => p[2]), ys = points.map((p) => p[1]), xs = points.map((p) => p[0])
const fmt = (v) => v.toFixed(2)
console.log(`x ${fmt(Math.min(...xs))}..${fmt(Math.max(...xs))}  y ${fmt(Math.min(...ys))}..${fmt(Math.max(...ys))}  z ${fmt(Math.min(...zs))}..${fmt(Math.max(...zs))}`)
console.log(`flipper vertices: ${flip.filter((f) => f !== 0).length} of ${count}`)
console.log(`SHOULDER ≈ (${fmt(root[0] / root[3])}, ${fmt(root[1] / root[3])}, ${fmt(root[2] / root[3])})`)
