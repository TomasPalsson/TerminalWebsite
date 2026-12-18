/**
 * Fetches the animals of the world outside from Sketchfab and turns them into small .glb files in public/models/world.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   SKETCHFAB_API_KEY=... node scripts/bake-creatures.mjs <cache dir> public/models/world [name ...]
 *
 * Every animal ends up in metres, standing on y = 0 (swimmers: lying about y = 0), nose towards +z, back towards +y.
 * The list below is also where the credits come from: `credits.json` beside the models is written from it, and
 * CREDITS.md and the page read that. Before adding one, look at its material and node names (scripts/recheck/model.mjs
 * prints them): names in the style of a commercial game mean the licence on the page is not the uploader's to give.
 */
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, flatten, join, meshopt, prune, resample, simplify, textureCompress, transformMesh, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { settle } from './bake-tracks.mjs'
import { CREATURES } from './creatures.mjs'

const [cache, out, ...only] = process.argv.slice(2)
if (!cache || !out) throw new Error('usage: bake-creatures.mjs <cache dir> <out dir> [name ...]')

/** The .glb as Sketchfab converts it, kept in the cache dir so a second run asks for nothing */
async function download(name, uid) {
  const file = `${cache}/${name}.glb`
  if (existsSync(file)) return file
  const key = process.env.SKETCHFAB_API_KEY
  if (!key) throw new Error(`${name}: not in ${cache} and no SKETCHFAB_API_KEY to fetch it with`)
  for (let attempt = 0; attempt < 5; attempt++) {
    const answer = await fetch(`https://api.sketchfab.com/v3/models/${uid}/download`, { headers: { Authorization: `Token ${key}` } })
    const links = answer.ok ? await answer.json() : null
    if (links?.glb?.url) {
      await writeFile(file, Buffer.from(await (await fetch(links.glb.url)).arrayBuffer()))
      return file
    }
    // Too many downloads in a row are refused for a while
    await new Promise((done) => setTimeout(done, 8000 * (attempt + 1)))
  }
  throw new Error(`${name}: Sketchfab would not hand over ${uid}`)
}

const multiply = (a, b) => {
  const m = new Array(16).fill(0)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) m[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return m
}
const scaling = (s) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]
const moving = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]
/** A turn about y by quarter turns or any angle: +z is carried towards +x */
const turning = (a) => [Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]

/** Drops what is not the animal: plinths, ground, props */
function keepOnly(doc, keep) {
  for (const node of doc.getRoot().listNodes()) {
    if (node.getMesh() && !keep.test(node.getName()) && !keep.test(node.getMesh().getName())) node.setMesh(null)
  }
}

/**
 * The box round a skeleton's joints. Some skinned meshes keep their vertices in a space of their own that only the
 * bones make sense of; their own bounds say nothing, and the joints (feet, ear tips, nose, tail) say nearly everything.
 */
function boneBounds(doc) {
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (const joint of doc.getRoot().listSkins().flatMap((skin) => skin.listJoints())) {
    joint.getWorldTranslation().forEach((v, k) => {
      b.min[k] = Math.min(b.min[k], v)
      b.max[k] = Math.max(b.max[k], v)
    })
  }
  return b
}

/**
 * Puts the animal on the origin in metres. Still animals have the change written into their vertices; a skinned one
 * keeps its skeleton as it was made and is wrapped in a node that carries the change.
 */
function fit(doc, recipe) {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
  const skinned = doc.getRoot().listSkins().length > 0
  const turn = turning(recipe.turn ?? 0)
  const wrap = doc.createNode('fit').setMatrix(turn)
  for (const child of scene.listChildren()) wrap.addChild(child)
  scene.addChild(wrap)
  const size = (b) => [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]]
  const first = recipe.measure === 'bones' ? boneBounds(doc) : getBounds(scene)
  const [, tall, long] = size(first)
  const s = recipe.length ? recipe.length / long : recipe.height / tall
  const mid = [(first.min[0] + first.max[0]) / 2, recipe.swims ? (first.min[1] + first.max[1]) / 2 : first.min[1], (first.min[2] + first.max[2]) / 2]
  const [dx, dy, dz] = recipe.shift ?? [0, 0, 0]
  wrap.setMatrix(multiply(moving(dx, dy, dz), multiply(scaling(s), multiply(moving(-mid[0], -mid[1], -mid[2]), turn))))
  if (skinned) return
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    transformMesh(mesh, node.getWorldMatrix())
  }
  for (const node of doc.getRoot().listNodes()) node.setMatrix(moving(0, 0, 0))
}

async function bake(name, recipe) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(await download(name, recipe.uid))
  if (recipe.keep) keepOnly(doc, recipe.keep)
  if (recipe.prepare) await recipe.prepare(doc)
  if (recipe.clips) {
    for (const clip of doc.getRoot().listAnimations()) if (!recipe.clips.test(clip.getName())) clip.dispose()
  }
  if (recipe.still) {
    // A model animated by a hundred copies of itself: only the first is wanted
    for (const clip of doc.getRoot().listAnimations()) clip.dispose()
    for (const mesh of doc.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) for (const target of primitive.listTargets()) primitive.removeTarget(target)
  }
  await doc.transform(dedup(), prune())
  fit(doc, recipe)
  const skinned = doc.getRoot().listSkins().length > 0
  if (!skinned) await doc.transform(flatten(), join({ keepNamed: false }))
  await doc.transform(weld())
  if (recipe.keepShare && recipe.keepShare < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: recipe.keepShare, error: recipe.error ?? 0.002 }))
  if (skinned) await doc.transform(resample({ tolerance: recipe.tolerance ?? 1e-4 }))
  if (skinned && recipe.slack) {
    // One unit of the skeleton in metres: the wrapping node carries all of the fitting
    const unit = Math.hypot(...doc.getRoot().listNodes().find((node) => node.getName() === 'fit').getMatrix().slice(0, 3))
    const { dropped, thinned } = settle(doc, recipe.slack, unit)
    console.log(`${name}: ${dropped} resting tracks dropped, ${thinned} keys thinned`)
  }
  for (const material of doc.getRoot().listMaterials()) {
    for (const drop of recipe.dropMaps ?? ['occlusion', 'metallicRoughness']) {
      if (drop === 'occlusion') material.setOcclusionTexture(null)
      if (drop === 'metallicRoughness' && material.getMetallicRoughnessTexture()) {
        // Without its map a material falls back on its factors, which with a map are usually 1 and 1: all metal
        material.setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(recipe.roughness ?? 0.85)
      }
      if (drop === 'normal') material.setNormalTexture(null)
      if (drop === 'emissive') material.setEmissiveTexture(null)
    }
  }
  // A normal map can be smaller than the colours it sits under
  if (recipe.normalTexture) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/i, resize: [recipe.normalTexture, recipe.normalTexture], quality: recipe.quality ?? 82 }))
  await doc.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [recipe.texture ?? 1024, recipe.texture ?? 1024], quality: recipe.quality ?? 82 }),
    // 'high' also folds normals and turns into fewer bytes; the page's decoder unfolds them
    meshopt({ encoder: MeshoptEncoder, level: recipe.packing ?? 'medium' })
  )
  const bytes = await io.writeBinary(doc)
  await writeFile(`${out}/${name}.glb`, bytes)
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]
  const b = getBounds(scene)
  const triangles = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0)
  const round = (v) => v.map((x) => +x.toFixed(2))
  console.log(`${name}: ${(bytes.length / 1024).toFixed(0)} kB, ${Math.round(triangles)} triangles, from ${round(b.min)} to ${round(b.max)}, clips: ${doc.getRoot().listAnimations().map((a) => a.getName()).join(', ') || 'none'}`)
}

await mkdir(cache, { recursive: true })
await mkdir(out, { recursive: true })
for (const [name, recipe] of Object.entries(CREATURES)) {
  if (only.length && !only.includes(name)) continue
  await bake(name, recipe)
}

const credits = Object.entries(CREATURES).map(([name, r]) => ({ file: `${name}.glb`, title: r.title, author: r.author, licence: r.licence, url: `https://sketchfab.com/3d-models/${r.uid}`, ...(r.note ? { note: r.note } : {}) }))
await writeFile(`${out}/credits.json`, JSON.stringify(credits, null, 2) + '\n')
const page = await readFile(`${out}/../CREDITS.md`, 'utf8').catch(() => '')
const [head] = page.split('\n## The world outside')
const lines = credits.map((c) => `- \`world/${c.file}\`: "${c.title}" by ${c.author}, ${c.licence}, ${c.url}${c.note ? ` (${c.note})` : ''}`)
await writeFile(`${out}/../CREDITS.md`, `${head.trimEnd()}\n\n## The world outside\n\nBaked by \`scripts/bake-creatures.mjs\` from Sketchfab; simplified, resized and recompressed, some posed or coloured anew.\n\n${lines.join('\n')}\n`)

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
