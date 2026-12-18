// node pop.mjs <out prefix> [quality ...] : what a hand-over between levels of detail changes in the picture, with the eye held still.
// Things far off are drawn from lighter shapes, and the swap happens as the walker crosses a line. To see only the swap:
// the picture is drawn at a spot, the walker steps STEP metres on towards what is looked at (default 2) and the world is
// given a few frames to deal itself out again, then the eye alone is put back and the picture drawn again without the
// world being told. What differs between the two is what pops. Writes <out>-<quality>-<spot>.png: before | after | difference x8,
// and says how many pixels differ by more than 8 of 255. The whole world is mounted as herd.mjs mounts it; needs no build.
//   VIEWS='name=x,z>tx,tz[,metres above the ground];...'   SIZE=1280,720   STEP=2   REPO=/other/checkout
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'; import { readFileSync, existsSync, writeFileSync } from 'fs'
const repo = (process.env.REPO || new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), world = repo + '/src/components/terminal/world'
const { build } = createRequire(createRequire(repo + '/package.json').resolve('vite'))('esbuild')
const [out = 'pop', ...asked] = process.argv.slice(2), qualities = asked.length ? asked : ['high'], [vw, vh] = (process.env.SIZE || '1280,720').split(',').map(Number)
const VIEWS = (process.env.VIEWS || 'elfrock=24.3,18.3>66,60,2;elfrock2=66,0.5>66,60,2;land=-1.35,6.5>14,30').split(';').map(v => { const [name, at] = v.split('='); return [name, ...at.split('>').map(q => q.split(',').map(Number))] })
const PLACES = readFileSync(world + '/places/index.ts', 'utf8').match(/\['\w+',/g).map(m => m.slice(2, -2))
const contents = `import React, { Suspense } from 'react'; import { createRoot } from 'react-dom/client'; import { Canvas, useFrame, useThree } from '@react-three/fiber'; import * as THREE from 'three'
import { Wilderness } from './World'; import { PLACES_ON_STAGE } from './places'; import { groundAt } from './terrain'; import { sceneStore } from '../sceneStore'
const quality = new URLSearchParams(location.search).get('q')
sceneStore.setState({ place: 'world', walk: true, quality, sound: false }); Object.assign(window, { THREE, groundAt, store: sceneStore })
function Hold() { useFrame(() => {}, 1); return null }
// Says whose every useFrame body is: a place's own are subscribed before this effect runs, and nobody else's in between
function Tag({ name, children }) { const get = useThree(s => s.get); React.useLayoutEffect(() => { for (const sub of get().internal.subscribers) sub.tag ??= name }); return children }
function Rest() { const get = useThree(s => s.get); React.useLayoutEffect(() => { for (const sub of get().internal.subscribers) sub.tag ??= 'basics' }); return null }
function App() { return <Canvas shadows={quality !== 'minimal'} dpr={1} frameloop="never" gl={{ antialias: false }} camera={{ fov: 42, near: 0.05, far: 1600 }} onCreated={s => { window.s = s }}><fog attach="fog" args={['#0b1d24', 30, 260]} /><Hold /><Suspense fallback={null}><Wilderness><Rest />{PLACES_ON_STAGE.map(([id, Part]) => <group key={id} name={id}><Suspense fallback={null}><Tag name={id}><Part /></Tag></Suspense></group>)}</Wilderness></Suspense></Canvas> }
createRoot(document.getElementById('root')).render(<App />)`
const r = await build({ stdin: { contents, resolveDir: world, loader: 'tsx' }, bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' }).catch(e => { console.log('BUILD FAILED\n' + e.message); process.exit(1) })
const b = await chromium.launch(BROWSER)
const prepare = () => { let a = 1; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }; window.T = 0; performance.now = () => window.T * 1000 }
// One spot: settled there and drawn; then the world is shown the walker a step on, and the same eye draws again
const pop = ({ at, to, step }) => {
  const stand = k => { const [dx, dz] = [to[0] - at[0], to[1] - at[1]], d = Math.hypot(dx, dz), [x, z] = [at[0] + dx / d * k, at[1] + dz / d * k]; s.camera.position.set(x, groundAt(x, z) + 1.62, z); s.camera.lookAt(to[0], groundAt(to[0], to[1]) + (to[2] ?? 1), to[1]); s.camera.updateMatrixWorld() }
  const draw = () => { s.gl.render(s.scene, s.camera); return s.gl.domElement.toDataURL('image/png') }
  stand(0); for (let i = 0; i < 20; i++) s.advance(T += 1 / 60); const before = draw()
  // Time all but stands still meanwhile, so that flames, snow and breath are where they were
  stand(step); for (let i = 0; i < 20; i++) s.advance(T += 1e-4); s.gl.render(s.scene, s.camera)
  stand(0); return [before, draw()]
}
// In a page of its own: the two pictures side by side with their difference, and the count
const compare = async ([a, b]) => {
  const load = src => new Promise(done => { const i = new Image(); i.onload = () => done(i); i.src = src }), [ia, ib] = [await load(a), await load(b)], [w, h] = [ia.width, ia.height]
  const c = Object.assign(document.createElement('canvas'), { width: w * 3, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ia, 0, 0); g.drawImage(ib, w, 0)
  const [pa, pb, pd] = [g.getImageData(0, 0, w, h), g.getImageData(w, 0, w, h), g.createImageData(w, h)]; let n = 0, most = 0
  for (let i = 0; i < pa.data.length; i += 4) { const d = Math.max(Math.abs(pa.data[i] - pb.data[i]), Math.abs(pa.data[i + 1] - pb.data[i + 1]), Math.abs(pa.data[i + 2] - pb.data[i + 2])); if (d > 8) n++; most = Math.max(most, d); pd.data[i] = pd.data[i + 1] = pd.data[i + 2] = Math.min(255, d * 8); pd.data[i + 3] = 255 }
  g.putImageData(pd, w * 2, 0); return { n, most, all: w * h, png: c.toDataURL('image/png') }
}
for (const quality of qualities) {
  const p = await b.newPage({ viewport: { width: vw, height: vh } }); const errs = new Set(); p.on('pageerror', e => errs.add(e.message.slice(0, 400))); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 400)))
  await p.addInitScript(prepare)
  await p.route('http://piece.local/**', t => { const u = new URL(t.request().url()).pathname; if (u === '/') return t.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#000"><div id=root style="width:100vw;height:100vh"></div><script src=/a.js></script>' }); if (u === '/a.js') return t.fulfill({ contentType: 'text/javascript', body: r.outputFiles[0].text }); const f = repo + '/public' + u; return existsSync(f) ? t.fulfill({ body: readFileSync(f) }) : t.abort() })
  await p.goto('http://piece.local/?q=' + quality); await p.waitForFunction(() => window.s, null, { timeout: 300000 }); await p.waitForFunction(ids => ids.every(id => window.s.scene.getObjectByName(id)?.children.length), PLACES, { timeout: 300000, polling: 1000 }); await p.waitForLoadState('networkidle'); await p.waitForTimeout(+(process.env.WAIT || 4000))
  await p.evaluate(() => { for (let i = 0; i < 4; i++) { s.advance(T += 1 / 60); s.gl.render(s.scene, s.camera) } })
  for (const [name, at, to] of VIEWS) {
    const d = await p.evaluate(compare, await p.evaluate(pop, { at, to, step: +(process.env.STEP || 2) }))
    writeFileSync(`${out}-${quality}-${name}.png`, Buffer.from(d.png.split(',')[1], 'base64'))
    console.log(`${quality} ${name}: ${d.n} of ${d.all} pixels differ by more than 8 (${(100 * d.n / d.all).toFixed(3)}%), largest ${d.most}`)
  }
  console.log([...errs].join('\n') || 'no errors'); await p.close()
}
await b.close()
