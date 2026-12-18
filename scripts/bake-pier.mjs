/**
 * Packs what lies about on the pier into one small .glb: Poly Haven's scanned barrel, sea chest and lifebuoy sharing
 * a single picture, a square of rusted iron in that picture's last corner for the ironwork made in code, and a
 * photograph of weathered deck planks for the boards.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   node scripts/bake-pier.mjs <downloads dir> public/models/world
 *
 * The downloads dir holds <asset>/<asset>.gltf with its 1k textures for the props, and <asset>/<asset>-diffuse.jpg
 * and <asset>/<asset>-nor_gl.png for the two surfaces, as served by api.polyhaven.com/files/<asset>. All CC0.
 * Every prop ends up centred, standing on y = 0. `iron` and `planks` are squares that only carry their corner of
 * the picture: the pier reads where it lies from their unwrapping.
 */
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { flatten, join, meshopt, prune, simplify, transformMesh, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

/** name: [source asset, which of its nodes, triangles kept]. The order is the order of the picture's quarters. */
const PROPS = {
  barrel: ['wooden_barrels_01', /barrel01$/, 1100],
  chest: ['wooden_crate_01', /./, 1300],
  buoy: ['lifebuoy', /./, 1100],
}
const IRON = 'rusty_metal_04'
const PLANKS = 'wood_planks_grey'
/** The shared picture and one quarter of it, in pixels; each quarter keeps a margin of its own edge so its neighbours do not bleed in */
const SHEET = 1024
const CELL = SHEET / 2
const MARGIN = 6
const LEAN_SHEET = 512
/** The planks' picture: finer across the boards, where the eye runs, than along them */
const PLANK_SIZE = [1024, 512]

const [source, target] = process.argv.slice(2)
if (!source || !target) throw new Error('usage: bake-pier.mjs <downloads dir> <out dir>')
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

/** One picture shrunk into its quarter, its edge pixels repeated into the margin */
const quarter = (file, size) => {
  const margin = (MARGIN * size) / CELL
  return sharp(file).resize(size - 2 * margin, size - 2 * margin).extend({ top: margin, bottom: margin, left: margin, right: margin, extendWith: 'copy' }).png().toBuffer()
}

/** Four pictures side by side, two rows of two */
async function sheet(files, size, quality) {
  const cell = size / 2
  const tiles = await Promise.all(files.map((file) => quarter(file, cell)))
  const laid = tiles.map((input, i) => ({ input, left: (i % 2) * cell, top: Math.floor(i / 2) * cell }))
  return sharp({ create: { width: size, height: size, channels: 3, background: '#808080' } }).composite(laid).webp({ quality }).toBuffer()
}

/** Where a point of a prop's own unwrapping lies in the shared picture */
const intoQuarter = (i, [u, v]) => [((i % 2) * CELL + MARGIN + u * (CELL - 2 * MARGIN)) / SHEET, (Math.floor(i / 2) * CELL + MARGIN + v * (CELL - 2 * MARGIN)) / SHEET]

/** A prop as plain numbers: one welded, thinned mesh, centred and standing on the ground */
async function shapeOf(asset, nodes, triangles) {
  const doc = await io.read(`${source}/${asset}/${asset}.gltf`)
  const root = doc.getRoot()
  for (const node of root.listNodes()) if (node.getMesh() && !nodes.test(node.getName())) node.setMesh(null)
  for (const node of root.listNodes()) if (node.getMesh()) transformMesh(node.getMesh(), node.getWorldMatrix())
  for (const node of root.listNodes()) node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  for (const primitive of root.listMeshes().flatMap((m) => m.listPrimitives())) primitive.setAttribute('TANGENT', null)
  await doc.transform(prune(), flatten(), join({ keepNamed: false }), weld())
  const [primitive] = root.listMeshes().flatMap((m) => m.listPrimitives())
  const before = primitive.getIndices().getCount() / 3
  await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: triangles / before, error: 0.01 }))
  const position = primitive.getAttribute('POSITION')
  const [min, max] = [position.getMin([]), position.getMax([])]
  const middle = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
  const at = Float32Array.from(position.getArray(), (v, k) => v - middle[k % 3])
  console.log(asset.padEnd(18), `triangles ${before} -> ${primitive.getIndices().getCount() / 3}`, 'size', max.map((v, k) => +(v - min[k]).toFixed(2)).join(' x '))
  return { at, normal: primitive.getAttribute('NORMAL').getArray(), uv: primitive.getAttribute('TEXCOORD_0').getArray(), index: primitive.getIndices().getArray() }
}

/** A square on the ground whose unwrapping covers the whole of a picture, or of one quarter of it */
const SQUARE = {
  at: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5]),
  normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
  uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]),
  index: new Uint16Array([0, 2, 1, 0, 3, 2]),
}

/** The deck's photograph around middle grey, so that the boards keep the colours they are given and gain only its grain, nails and stains */
async function planksPicture() {
  const { data, info } = await sharp(`${source}/${PLANKS}/${PLANKS}-diffuse.jpg`).resize(...PLANK_SIZE, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const mean = [0, 1, 2].map((c) => data.reduce((sum, v, i) => (i % 3 === c ? sum + v : sum), 0) / (data.length / 3))
  const out = Buffer.from(data.map((v, i) => Math.min(255, Math.max(0, (v / mean[i % 3]) * 128))))
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 72 }).toBuffer()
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

const assets = Object.values(PROPS).map(([asset]) => asset)
const colours = [...assets.map((a) => `${source}/${a}/textures/${a.replace('wooden_barrels_01', 'wooden_barrels_01_barrel01')}_diff_1k.jpg`), `${source}/${IRON}/${IRON}-diffuse.jpg`]
const leans = [...assets.map((a) => `${source}/${a}/textures/${a.replace('wooden_barrels_01', 'wooden_barrels_01_barrel01')}_nor_gl_1k.jpg`), `${source}/${IRON}/${IRON}-nor_gl.png`]
const props = out.createMaterial('props').setRoughnessFactor(0.85).setMetallicFactor(0)
  .setBaseColorTexture(picture('props', await sheet(colours, SHEET, 74)))
  .setNormalTexture(picture('propsLean', await sheet(leans, LEAN_SHEET, 76)))
const planks = out.createMaterial('planks').setRoughnessFactor(0.8).setMetallicFactor(0).setBaseColorTexture(picture('planks', await planksPicture()))

const names = Object.keys(PROPS)
for (const [i, name] of names.entries()) {
  const shape = await shapeOf(...PROPS[name])
  const uv = new Float32Array(shape.uv.length)
  for (let k = 0; k < uv.length; k += 2) uv.set(intoQuarter(i, [shape.uv[k], shape.uv[k + 1]]), k)
  add(name, props, { ...shape, uv })
}
add('iron', props, { ...SQUARE, uv: Float32Array.from([0, 2, 4, 6].flatMap((k) => intoQuarter(names.length, [SQUARE.uv[k], SQUARE.uv[k + 1]]))) })
add('planks', planks, SQUARE)

await out.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
const glb = await io.writeBinary(out)
await writeFile(`${target}/pier.glb`, glb)
console.log(`pier.glb ${(glb.length / 1024).toFixed(0)} kB`)

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
