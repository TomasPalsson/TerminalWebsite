/**
 * Turns Poly Haven's scanned rocks and stumps into the small .glb files the wood scatters over the land.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   node scripts/bake-nature.mjs <downloads dir> public/models/world [name ...]
 *
 * The downloads dir holds <asset>/<asset>.gltf (1k textures) as served by api.polyhaven.com/files/<asset>.
 * Every part ends up centred on its own middle, standing on y = 0, cut down to the triangles asked for, with one
 * colour picture and one of the surface's lean. A set keeps its parts apart, named part0, part1 and so on.
 */
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, flatten, meshopt, prune, simplifyPrimitive, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

/** name: [source asset, triangles for each part, size of the colour picture, size of the normal picture] */
const NATURE = {
  rocks: ['rock_moss_set_01', 320, 1024, 512],
  stump: ['tree_stump_01', 700, 512, 512],
}

const [source, target, ...only] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const trianglesOf = (mesh) => mesh.listPrimitives().reduce((sum, p) => sum + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0)

async function bake(name) {
  const [asset, triangles, colour, lean] = NATURE[name]
  const doc = await io.read(`${source}/${asset}/${asset}.gltf`)
  const root = doc.getRoot()
  root.listMaterials().forEach((m) => m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.9).setDoubleSided(false))
  const parts = root.listNodes().filter((n) => n.getMesh())
  parts.forEach((node, i) => {
    const { min, max } = getBounds(node)
    const [x, y, z] = node.getTranslation()
    node.setTranslation([x - (min[0] + max[0]) / 2, y - min[1], z - (min[2] + max[2]) / 2]).setName(`part${i}`)
  })
  await doc.transform(prune(), dedup(), flatten(), weld())
  const most = Math.max(...root.listMeshes().map(trianglesOf))
  // Each part is cut by itself, so a small one keeps as many triangles as a large one
  for (const mesh of root.listMeshes()) {
    const ratio = triangles / trianglesOf(mesh)
    if (ratio < 1) mesh.listPrimitives().forEach((p) => simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 1 }))
  }
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [colour, colour], quality: 78, slots: /^baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [lean, lean], quality: 74, slots: /^normal/ }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  )
  const glb = await io.writeBinary(doc)
  const now = root.listMeshes().map(trianglesOf).join(' ')
  console.log(name.padEnd(10), `${(glb.length / 1024).toFixed(0)} KB`.padStart(8), `triangles ${most} -> ${now}`)
  await writeFile(`${target}/${name}.glb`, glb)
}

for (const name of only.length ? only : Object.keys(NATURE)) await bake(name)

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
