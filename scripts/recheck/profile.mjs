// node profile.mjs <file.glb> [axis 0|1|2] [step] : the extent of a model slice by slice along one axis, in metres
// run from the repo root after the npm i line in scripts/bake-creatures.mjs; finds where limbs, fins and tails begin
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(process.argv[2]); const axis = +(process.argv[3] ?? 2), step = +(process.argv[4] ?? 0.5)
const rows = new Map()
for (const node of doc.getRoot().listNodes()) { const m = node.getMesh(); if (!m) continue; const w = node.getWorldMatrix(); for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'); const q = [0,0,0]
  for (let i = 0; i < a.getCount(); i++) { a.getElement(i, q); const v = [w[0]*q[0]+w[4]*q[1]+w[8]*q[2]+w[12], w[1]*q[0]+w[5]*q[1]+w[9]*q[2]+w[13], w[2]*q[0]+w[6]*q[1]+w[10]*q[2]+w[14]]; const k = Math.round(v[axis] / step) * step; const r = rows.get(k) ?? { n: 0, min: [9,9,9], max: [-9,-9,-9] }; r.n++; for (let j = 0; j < 3; j++) { r.min[j] = Math.min(r.min[j], v[j]); r.max[j] = Math.max(r.max[j], v[j]) } rows.set(k, r) } } }
for (const [k, r] of [...rows].sort((a, b) => a[0] - b[0])) console.log(k.toFixed(2), r.n, 'x', r.min[0].toFixed(2), r.max[0].toFixed(2), 'y', r.min[1].toFixed(2), r.max[1].toFixed(2), 'z', r.min[2].toFixed(2), r.max[2].toFixed(2))
