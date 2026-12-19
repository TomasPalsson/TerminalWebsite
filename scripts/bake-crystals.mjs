/**
 * Turns Sketchfab's "CrystalPack" (Vergil190202, CC-BY, 25ff46fd33624c91b36307575b000891, the 1k .glb) into
 * public/models/crystals.glb: its five single crystals, each standing on the origin with its foot centred, 1 tall,
 * named c0..c4, plus the pack's frost (base colour) and normal pictures. world/places/iceCaveCrystals.ts sizes and
 * places them; the cave's own shader colours them by note.
 *
 *   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
 *   node scripts/bake-crystals.mjs <downloaded.glb> public/models/crystals.glb
 */
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { clearNodeTransform, flatten, prune, textureCompress } from '@gltf-transform/functions'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
await doc.transform(flatten())
const root = doc.getRoot()
for (const node of root.listNodes()) if (node.getMesh()) clearNodeTransform(node)

// The singles are the tall, light ones; the clusters (hundreds of triangles) and their rock bases go
const singles = root.listNodes().filter((n) => {
  const p = n.getMesh()?.listPrimitives()[0]
  if (!p || p.getMaterial()?.getName() !== 'Crystal') return false
  const { min, max } = getBounds(n)
  return max[1] - min[1] > 2.5 * (max[0] - min[0])
})
if (singles.length !== 5) throw new Error(`expected 5 single crystals, found ${singles.length}`)

singles.forEach((node, i) => {
  const prim = node.getMesh().listPrimitives()[0]
  const pos = prim.getAttribute('POSITION')
  const { min, max } = getBounds(node)
  const height = max[1] - min[1]
  // The foot: the middle of the lowest tenth
  const foot = [0, 0]
  let n = 0
  for (let k = 0; k < pos.getCount(); k++) {
    const p = pos.getElement(k, [])
    if (p[1] < min[1] + height * 0.1) (foot[0] += p[0]), (foot[1] += p[2]), n++
  }
  for (let k = 0; k < pos.getCount(); k++) {
    const p = pos.getElement(k, [])
    pos.setElement(k, [(p[0] - foot[0] / n) / height, (p[1] - min[1]) / height, (p[2] - foot[1] / n) / height])
  }
  prim.setAttribute('TANGENT', null)
  node.setName(`c${i}`)
  node.getMesh().setName(`c${i}`)
})
for (const node of root.listNodes()) if (node.getMesh() && !singles.includes(node)) node.dispose()

await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80, slots: /^baseColor/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80, slots: /^normal/ }),
  prune()
)
// Roughness is not used by the cave's shader
for (const m of root.listMaterials()) m.setMetallicRoughnessTexture(null)
await doc.transform(prune())
await writeFile(process.argv[3], await io.writeBinary(doc))
console.log(`${singles.length} crystals, ${root.listTextures().length} textures`)
