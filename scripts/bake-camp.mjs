/**
 * Packs what is photographed at the campfire and the cabin into one small .glb: Poly Haven's scanned ring of hearth
 * stones and a hatchet sharing a single picture, and a photograph of burnt ground for the earth round the fire.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   node scripts/bake-camp.mjs <downloads dir> public/models/world
 *
 * The downloads dir holds <asset>/<asset>.gltf with its 1k textures for the two props and
 * burned_ground_01/burned_ground_01-diffuse.jpg, as served by api.polyhaven.com/files/<asset>. All CC0:
 * stone_fire_pit by Sebastian Platen, hatchet by Ulan Cabanilla and James Ray Cock, burned_ground_01 by Rob Tuytel.
 * Both props end up centred, standing on y = 0. `ground` is a square that only carries its picture.
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { flatten, join, meshopt, prune, simplify, transformMesh, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

/** name: [source asset, triangles kept]. The order is the order of the picture's halves, left to right. */
const PROPS = { pit: ['stone_fire_pit', 3400], hatchet: ['hatchet', 1000] }
const GROUND = 'burned_ground_01'
/** One half of the shared picture, in pixels, and the margin each half keeps of its own edge so its neighbour does not bleed in */
const CELL = 768
const MARGIN = 6
const LEAN_CELL = 384
const GROUND_SIZE = 512

const [source, target] = process.argv.slice(2)
if (!source || !target) throw new Error('usage: bake-camp.mjs <downloads dir> <out dir>')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

/** One picture shrunk into its half, its edge pixels repeated into the margin */
const half = (file, size) => {
  const margin = Math.round((MARGIN * size) / CELL)
  return sharp(file).resize(size - 2 * margin, size - 2 * margin).extend({ top: margin, bottom: margin, left: margin, right: margin, extendWith: 'copy' }).png().toBuffer()
}

/** The pictures side by side */
async function sheet(files, size, quality) {
  const tiles = await Promise.all(files.map((file) => half(file, size)))
  const laid = tiles.map((input, i) => ({ input, left: i * size, top: 0 }))
  return sharp({ create: { width: size * files.length, height: size, channels: 3, background: '#808080' } }).composite(laid).webp({ quality }).toBuffer()
}

/** Where a point of a prop's own unwrapping lies in the shared picture */
const intoHalf = (i, count, [u, v]) => [(i * CELL + MARGIN + u * (CELL - 2 * MARGIN)) / (CELL * count), (MARGIN + v * (CELL - 2 * MARGIN)) / CELL]

/** A prop as plain numbers: one welded, thinned mesh, centred and standing on the ground */
async function shapeOf(asset, triangles) {
  const doc = await io.read(`${source}/${asset}/${asset}.gltf`)
  const root = doc.getRoot()
  for (const node of root.listNodes()) if (node.getMesh()) transformMesh(node.getMesh(), node.getWorldMatrix())
  for (const node of root.listNodes()) node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  for (const primitive of root.listMeshes().flatMap((m) => m.listPrimitives())) primitive.setAttribute('TANGENT', null)
  await doc.transform(prune(), flatten(), join({ keepNamed: false }), weld())
  const [primitive] = root.listMeshes().flatMap((m) => m.listPrimitives())
  const before = primitive.getIndices().getCount() / 3
  if (before > triangles) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: triangles / before, error: 0.01 }))
  const position = primitive.getAttribute('POSITION')
  const [min, max] = [position.getMin([]), position.getMax([])]
  const middle = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
  const at = Float32Array.from(position.getArray(), (v, k) => v - middle[k % 3])
  console.log(asset.padEnd(18), `triangles ${before} -> ${primitive.getIndices().getCount() / 3}`, 'size', max.map((v, k) => +(v - min[k]).toFixed(2)).join(' x '))
  return { at, normal: primitive.getAttribute('NORMAL').getArray(), uv: primitive.getAttribute('TEXCOORD_0').getArray(), index: primitive.getIndices().getArray() }
}

const SQUARE = {
  at: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]),
  normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
  index: new Uint16Array([0, 2, 1, 0, 3, 2]),
}

const out = new Document()
const buffer = out.createBuffer()
const scene = out.createScene()
const picture = (name, image) => out.createTexture(name).setMimeType('image/webp').setImage(image)

function add(name, material, { at, normal, uv, index }) {
  const primitive = out.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(new Float32Array(at)).setBuffer(buffer))
    .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(new Float32Array(normal)).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(new Float32Array(uv)).setBuffer(buffer))
    .setIndices(out.createAccessor().setType('SCALAR').setArray(new Uint16Array(index)).setBuffer(buffer))
  scene.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(primitive)))
}

const names = Object.keys(PROPS)
const assets = names.map((name) => PROPS[name][0])
const props = out.createMaterial('props').setRoughnessFactor(0.85).setMetallicFactor(0)
  .setBaseColorTexture(picture('props', await sheet(assets.map((a) => `${source}/${a}/textures/${a}_diff_1k.jpg`), CELL, 76)))
  .setNormalTexture(picture('propsLean', await sheet(assets.map((a) => `${source}/${a}/textures/${a}_nor_gl_1k.jpg`), LEAN_CELL, 76)))
const burnt = await sharp(`${source}/${GROUND}/${GROUND}-diffuse.jpg`).resize(GROUND_SIZE, GROUND_SIZE).webp({ quality: 70 }).toBuffer()
const ground = out.createMaterial('ground').setRoughnessFactor(0.9).setMetallicFactor(0).setBaseColorTexture(picture('ground', burnt))

for (const [i, name] of names.entries()) {
  const shape = await shapeOf(...PROPS[name])
  const uv = new Float32Array(shape.uv.length)
  for (let k = 0; k < uv.length; k += 2) uv.set(intoHalf(i, names.length, [shape.uv[k], shape.uv[k + 1]]), k)
  add(name, props, { ...shape, uv })
}
add('ground', ground, SQUARE)

await out.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
const glb = await io.writeBinary(out)
await writeFile(`${target}/camp.glb`, glb)
console.log(`camp.glb ${(glb.length / 1024).toFixed(0)} kB`)

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
