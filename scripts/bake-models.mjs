/**
 * Turns Poly Haven glTF downloads into the small .glb props in public/models.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
 *   node scripts/bake-models.mjs <downloads dir> public/models [name ...]
 *
 * The downloads dir holds <asset>/<asset>.gltf (1k textures) as served by api.polyhaven.com/files/<asset>.
 * Sets are split, broken scales fixed, parts merged per material, and every prop ends up standing on y = 0.
 */
import { NodeIO, getBounds } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, flatten, join, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const quaternionZ = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

/** Stands the loose pens of the stationery set in their cup */
function fillCup(nodes) {
  const cup = nodes.find((n) => n.getName().endsWith('pencilcup'))
  const { min, max } = getBounds(cup)
  const centre = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
  nodes.filter((n) => /pen/.test(n.getName()) && n !== cup).forEach((pen, i, all) => {
    const b = getBounds(pen)
    const around = (i / all.length) * Math.PI * 2
    const tilt = 0.16 * Math.cos(around)
    const [x, y, z] = pen.getTranslation()
    // Rotating about the pen's low end: first move that end to the origin
    const end = [b.min[0] - x, (b.min[1] + b.max[1]) / 2 - y, (b.min[2] + b.max[2]) / 2 - z]
    const a = Math.PI / 2 - tilt
    const rx = end[0] * Math.cos(a) - end[1] * Math.sin(a)
    const ry = end[0] * Math.sin(a) + end[1] * Math.cos(a)
    pen.setRotation(quaternionZ(a))
    pen.setTranslation([centre[0] + Math.cos(around) * 0.014 - rx, centre[1] + 0.005 - ry, centre[2] + Math.sin(around) * 0.022 - end[2]])
  })
}

/** name: [source asset, texture size, share of triangles kept, { keep: node filter, scale, arrange }] */
const PROPS = {
  scope: ['vintage_spacecraft_instrument', 1024, 0.7],
  notebook: ['binder_notebook', 512, 0.5, { keep: /notebook$/ }],
  notebook_closed: ['binder_notebook', 512, 0.5, { keep: /closed$/ }],
  encyclopedia: ['book_encyclopedia_set_01', 512, 0.15, { keep: /book(0[1-9]|10)$/ }],
  frame_dark: ['standing_picture_frame_01', 512, 1],
  frame_light: ['standing_picture_frame_02', 512, 1],
  lounge_chair: ['mid_century_lounge_chair', 1024, 1],
  cat: ['concrete_cat_statue', 512, 0.6],
  succulent: ['potted_plant_04', 512, 1],
  floor_plant: ['potted_plant_02', 1024, 0.2],
  boombox: ['boombox', 512, 0.6],
  camera_01: ['Camera_01', 512, 0.5],
  portable_cassette_player: ['portable_cassette_player', 512, 0.6],
  pencil_cup: ['stationery_supplies', 512, 1, { keep: /pen/, arrange: fillCup }],
  circuit_board: ['circuit_board', 512, 0.5],
  multimeter: ['retro_multimeter', 512, 0.7],
  screwdriver: ['screwdrivers_02', 256, 1, { keep: /_a$/ }],
  spectacles: ['round_spectacles', 256, 0.6],
  watch: ['digital_wrist_watch', 512, 0.7],
  gamepad: ['gamepad', 512, 1],
  thermos: ['plastic_thermos', 512, 0.8],
  cine_camera: ['vintage_video_camera', 512, 0.5],
  sideboard: ['modern_wooden_cabinet', 1024, 0.35],
  television: ['television_02', 1024, 1],
  sofa: ['sofa_02', 1024, 1],
  pillow: ['throw_pillows_01', 512, 0.6, { keep: /pillow01$/ }],
  coffee_table: ['modern_coffee_table_01', 1024, 1],
  chess: ['chess_set', 512, 0.1],
  ukulele: ['Ukulele_01', 512, 0.7],
  steel_shelves: ['steel_frame_shelves_01', 512, 1, { scale: 0.1 }],
  cardboard_box: ['cardboard_box_01', 512, 0.25],
  suitcase: ['vintage_suitcase', 512, 0.6, { keep: /_01_/ }],
  alarm_clock: ['alarm_clock_01', 512, 0.5],
  microscope: ['vintage_microscope', 512, 0.5],
  tall_table: ['side_table_tall_01', 512, 0.6],
  vase: ['ceramic_vase_01', 256, 0.3],
  moon_rock: ['moon_rock_01', 256, 1, { keep: /LOD1$/ }],
  croissant: ['croissant', 512, 1],
  pipe_lamp: ['industrial_pipe_lamp', 512, 0.8],
  horse: ['horse_statue_01', 512, 0.35],
  projector: ['filmstrip_projector_8mm', 512, 0.4],
  wall_phone: ['vintage_telephone_wall_clock', 512, 0.6],
}

const [source, target, ...only] = process.argv.slice(2)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

async function bake(name) {
  const [asset, textureSize, ratio, { keep, scale = 1, arrange } = {}] = PROPS[name]
  const doc = await io.read(`${source}/${asset}/${asset}.gltf`)
  const root = doc.getRoot()
  root.listAnimations().forEach((a) => a.dispose())
  if (keep) root.listNodes().filter((n) => n.getMesh() && !keep.test(n.getName())).forEach((n) => n.dispose())
  arrange?.(root.listNodes().filter((n) => n.getMesh()))
  const scene = root.listScenes()[0]
  const { min, max } = getBounds(scene)
  const holder = doc.createNode(name).setScale([scale, scale, scale])
  holder.setTranslation([(-(min[0] + max[0]) / 2) * scale, -min[1] * scale, (-(min[2] + max[2]) / 2) * scale])
  scene.listChildren().forEach((child) => holder.addChild(child))
  scene.addChild(holder)
  const steps = [prune(), dedup(), flatten(), join(), weld()]
  if (ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 }))
  steps.push(
    // Surface detail survives at half the size of the colour
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize, textureSize], quality: 74, slots: /^(baseColor|emissive)/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [textureSize / 2, textureSize / 2], quality: 74, slots: /^(normal|metallic|occlusion)/ }),
    prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await doc.transform(...steps)
  const glb = await io.writeBinary(doc)
  const size = max.map((v, i) => ((v - min[i]) * scale).toFixed(2)).join(' x ')
  console.log(name.padEnd(16), `${(glb.length / 1024).toFixed(0)} KB`.padStart(8), size)
  await writeFile(`${target}/${name}.glb`, glb)
  return glb.length
}

let total = 0
for (const name of only.length ? only : Object.keys(PROPS)) total += await bake(name)
console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB`)
// The room's models are asked for by the version of their bytes: a model baked anew gets a new address
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
