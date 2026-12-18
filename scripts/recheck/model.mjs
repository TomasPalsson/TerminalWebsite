// node model.mjs <file.glb> <out.png> [clip name or index] [seconds] : six views of one model, lit plainly, with what it is made of
// prints size, triangles, materials, textures and clips, so a download can be judged before it is baked
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'; import { readFileSync } from 'fs'
const repo = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), req = createRequire(repo + '/package.json')
const { build } = createRequire(req.resolve('vite'))('esbuild'); const [file, out, clip = '', seconds = '0.4'] = process.argv.slice(2)
const contents = `import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(1500, 1000); document.body.appendChild(r.domElement); r.setScissorTest(true)
const scene = new THREE.Scene(); scene.background = new THREE.Color('#5c6670'); scene.add(new THREE.HemisphereLight('#ffffff', '#56606c', 2.2)); const sun = new THREE.DirectionalLight('#fff', 2.4); sun.position.set(3, 5, 4); scene.add(sun)
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('/m.glb', (g) => {
  scene.add(g.scene); const mixer = new THREE.AnimationMixer(g.scene); const want = ${JSON.stringify(clip)}
  const c = g.animations.find((a, i) => a.name === want || String(i) === want); if (c) { mixer.clipAction(c).play(); mixer.setTime(${+seconds}) }
  g.scene.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g.scene, true), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()); let tris = 0, verts = 0; const mats = new Map(), tex = new Set(), attrs = new Set()
  g.scene.traverse((o) => { if (!o.isMesh) return; const n = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; tris += n / 3; verts += o.geometry.attributes.position.count; Object.keys(o.geometry.attributes).forEach((a) => attrs.add(a)); for (const m of [].concat(o.material)) { mats.set(m.name || m.uuid.slice(0, 6), (o.isSkinnedMesh ? 'skinned ' : '') + m.type); for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (m[k]) tex.add(k + ' ' + m[k].image.width + 'x' + m[k].image.height) } })
  const far = Math.max(size.x, size.y, size.z) * 1.9; scene.add(new THREE.AxesHelper(far * 0.25))
  const views = [[1, 0.25, 1], [-1, 0.25, 1], [1, 0, 0], [0, 0, 1], [0, 1, 0.001], [-1, 0.5, -1]]
  views.forEach((v, i) => { const cam = new THREE.PerspectiveCamera(32, 1, far / 100, far * 10); cam.position.copy(mid).add(new THREE.Vector3(...v).normalize().multiplyScalar(far)); cam.lookAt(mid); const [x, y] = [(i % 3) * 500, 500 - Math.floor(i / 3) * 500]; r.setViewport(x, y, 500, 500); r.setScissor(x, y, 500, 500); r.render(scene, cam) })
  window.done = { size: size.toArray().map((v) => +v.toFixed(3)), min: box.min.toArray().map((v) => +v.toFixed(3)), tris: Math.round(tris), verts, attrs: [...attrs], materials: Object.fromEntries(mats), textures: [...tex], clips: g.animations.map((a) => a.name + ' ' + a.duration.toFixed(2) + 's'), nodes: (() => { let n = 0, bones = 0; g.scene.traverse((o) => { n++; if (o.isBone) bones++ }); return n + ' nodes, ' + bones + ' bones' })() }
}, undefined, (e) => { window.done = { error: String(e) } })`
const r = await build({ stdin: { contents, resolveDir: repo, loader: 'js' }, bundle: true, write: false, format: 'iife', logLevel: 'error' })
const b = await chromium.launch(BROWSER); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 400)))
await p.route('http://model.local/**', (t) => { const u = new URL(t.request().url()).pathname; if (u === '/') return t.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><script src=/a.js></script>' }); if (u === '/a.js') return t.fulfill({ contentType: 'text/javascript', body: r.outputFiles[0].text }); return t.fulfill({ body: readFileSync(file) }) })
await p.goto('http://model.local/'); await p.waitForFunction(() => window.done, null, { timeout: 60000 }); await p.waitForTimeout(600)
console.log(JSON.stringify(await p.evaluate(() => window.done))); await p.screenshot({ path: out }); await b.close()
