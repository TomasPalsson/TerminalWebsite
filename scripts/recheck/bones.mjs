// node scripts/recheck/bones.mjs <file.glb> [depth] : the skeleton as a tree, each bone with where it sits in the world (run from the repo root)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2]); const max = +(process.argv[3] ?? 99)
const joints = new Set(doc.getRoot().listSkins().flatMap((s) => s.listJoints()))
const show = (n, d) => { if (d > max) return; const w = n.getWorldTranslation().map((v) => v.toFixed(2)).join(','); console.log('  '.repeat(d) + n.getName() + (joints.has(n) ? '' : ' (no skin)') + ' @' + w + (n.getMesh() ? ' [mesh]' : '')); n.listChildren().forEach((c) => show(c, d + 1)) }
for (const s of doc.getRoot().listScenes()) s.listChildren().forEach((c) => show(c, 0))
