// node herd.mjs [quality ...] : what the animals cost a frame, counted, from four spots outside. Needs no server and no build.
// Time cannot be measured without a graphics card, so this counts what a frame does instead: draw calls, triangles,
// skinned meshes drawn (in the picture / into the moon's shadow), skeletons and bones sent to the card, mixers run and
// the bones they blend, meshes set to throw a shadow; and the milliseconds of script in the animals' own useFrame
// bodies (of all places' in brackets), which is a real measure wherever it is run.
//   REPO=/other/checkout  counts that checkout instead of this one (before and after)     SIZE=480,270
//   DETAIL=1  also lists, per spot, the triangles each place has drawn in the picture and into the shadow, in thousands, and its draw calls in the picture
//   LIST=1  also names every mesh drawn in the picture and into the shadow from each spot: place, what it is, triangles, metres off, and `free` when it is never culled
//   SHOTS=/some/prefix  keeps the last frame drawn from each spot as <prefix>-<quality>-<spot>.png: time is stepped, so the same code gives the same picture
//   VIEWS='name=x,z>tx,tz[,metres above the ground];...' other spots     STEPS=180 frames stepped per spot (1/60 s each), DRAWN=8 of them drawn
// The whole world is mounted as World.tsx mounts it, less what lies about between the places. Time is stepped by hand.
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'; import { readFileSync, existsSync } from 'fs'
const repo = (process.env.REPO || new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), world = repo + '/src/components/terminal/world'
const { build } = createRequire(createRequire(repo + '/package.json').resolve('vite'))('esbuild')
const qualities = process.argv.slice(2).length ? process.argv.slice(2) : ['high', 'minimal'], [vw, vh] = (process.env.SIZE || '480,270').split(',').map(Number)
const VIEWS = (process.env.VIEWS || 'door=-1.35,6.5>14,30;farm=22,21>31,17;wood=44,36>52,42;sea=6,-36>4,-80,16').split(';').map(v => { const [name, at] = v.split('='); return [name, ...at.split('>').map(q => q.split(',').map(Number))] })
const PLACES = readFileSync(world + '/places/index.ts', 'utf8').match(/\['\w+',/g).map(m => m.slice(2, -2))
const ANIMALS = ['birds', 'cat', 'dog', 'farm', 'fox', 'horses', 'ptarmigans', 'reindeer', 'seals', 'whale', 'wood']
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

// In the page: counters hung on three itself, and a clock of the script's own
const prepare = () => {
  let a = 1; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  window.real = performance.now.bind(performance); window.T = 0; performance.now = () => window.T * 1000
}
const hook = () => {
  const n = window.n = { mixers: 0, mixed: 0, skeletons: 0, bones: 0, skinned: 0, shadowed: 0, shadowedSkinned: 0, ms: {}, tris: {}, shade: {}, calls: {}, who: new Map(), shadeWho: new Map() }, bonesOf = new WeakMap()
  const { AnimationMixer, Skeleton } = THREE, mix = AnimationMixer.prototype.update, send = Skeleton.prototype.update
  AnimationMixer.prototype.update = function (dt) { n.mixers++; let k = bonesOf.get(this); if (k === undefined) { k = 0; this.getRoot().traverse(o => o.isBone && k++); bonesOf.set(this, k) } n.mixed += k; return mix.call(this, dt) }
  Skeleton.prototype.update = function () { n.skeletons++; n.bones += this.bones.length; return send.call(this) }
  // Every useFrame body is timed under the name of the place that asked for it
  for (const sub of s.internal.subscribers) { const ref = sub.ref; sub.ref = { get current() { return (...args) => { const t = real(); ref.current(...args); n.ms[sub.tag] = (n.ms[sub.tag] || 0) + real() - t } } } }
  s.scene.traverse(o => { if (!o.isMesh && !o.isPoints) return; const [draw, shade] = [o.onBeforeRender, o.onBeforeShadow]
    let top = o; while (top.parent && top.parent !== s.scene) top = top.parent
    const place = top.name || 'basics', size = () => Math.min(o.geometry.drawRange.count, (o.geometry.index ?? o.geometry.attributes.position)?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1)
    o.onBeforeRender = function (...args) { if (o.isSkinnedMesh) n.skinned++; n.tris[place] = (n.tris[place] || 0) + size(); n.calls[place] = (n.calls[place] || 0) + 1; n.who.set(o, place); return draw.apply(this, args) }
    o.onBeforeShadow = function (...args) { n.shadowed++; if (o.isSkinnedMesh) n.shadowedSkinned++; n.shade[place] = (n.shade[place] || 0) + size(); n.shadeWho.set(o, place); return shade.apply(this, args) } })
  s.gl.info.autoReset = false
}
// One spot: stepped for a while with nothing drawn (the script's time), then a few frames drawn and counted
const measure = ({ at, to, steps, drawn, animals }) => {
  s.camera.position.set(at[0], groundAt(at[0], at[1]) + 1.62, at[1]); s.camera.lookAt(to[0], groundAt(to[0], to[1]) + (to[2] ?? 1), to[1]); s.camera.updateMatrixWorld()
  const zero = () => { for (const k in n) if (typeof n[k] === 'number') n[k] = 0; n.ms = {}; n.tris = {}; n.shade = {}; n.calls = {}; n.who.clear(); n.shadeWho.clear() }, list = (o, per = 1000, d = 1) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / drawn / per).toFixed(d)}`).join(', '), sum = keys => Object.entries(n.ms).reduce((t, [k, v]) => t + (!keys || keys.includes(k) ? v : 0), 0)
  for (let i = 0; i < 30; i++) s.advance(T += 1 / 60)
  zero(); for (let i = 0; i < steps; i++) s.advance(T += 1 / 60)
  const out = { animalMs: sum(animals) / steps, allMs: sum() / steps, most: Object.entries(n.ms).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${(v / steps).toFixed(2)}`).join(', '), mixers: n.mixers / steps, mixed: n.mixed / steps }
  zero(); let calls = 0, tris = 0
  for (let i = 0; i < drawn; i++) { s.advance(T += 1 / 60); s.gl.info.reset(); s.gl.render(s.scene, s.camera); calls += s.gl.info.render.calls; tris += s.gl.info.render.triangles }
  let casters = 0, animalsThere = 0, loose = 0; const ball = new THREE.Sphere()
  s.scene.traverse(o => { if (o.isMesh && o.castShadow && o.visible) casters++; if (!o.isSkinnedMesh) return; animalsThere++
    // Does the ball it is culled by hold it, as it is posed now? (only asked of those that are culled at all)
    if (!o.frustumCulled || !o.boundingSphere) return; ball.copy(o.boundingSphere); o.computeBoundingSphere(); const over = o.boundingSphere.center.distanceTo(ball.center) + o.boundingSphere.radius * 0.8 - ball.radius; o.boundingSphere.copy(ball); if (over > 0) loose++ })
  const names = o => { const l = []; for (let q = o; q && q !== s.scene && l.length < 4; q = q.parent) l.unshift(q.name || q.type); return l.join('/') }, mid = new THREE.Vector3()
  const told = ([o, place]) => { o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); mid.copy((o.boundingSphere ?? o.geometry.boundingSphere).center).applyMatrix4(o.matrixWorld); return `${place}: ${names(o)} ${o.material.type}${o.material.transparent ? ' clear' : ''} ${Math.round(Math.min(o.geometry.drawRange.count, (o.geometry.index ?? o.geometry.attributes.position).count) / 3 * (o.isInstancedMesh ? o.count : 1))} tris, ${mid.distanceTo(s.camera.position).toFixed(0)} m${o.frustumCulled ? '' : ', free'}` }
  const who = [...n.who].map(told).sort(), shadeWho = [...n.shadeWho].map(told).sort()
  return { ...out, who, shadeWho, calls: calls / drawn, tris: tris / drawn, skinned: n.skinned / drawn, shadowed: n.shadowed / drawn, shadowedSkinned: n.shadowedSkinned / drawn, skeletons: n.skeletons / drawn, bones: n.bones / drawn, drawnTris: list(n.tris), shadeTris: list(n.shade), drawnCalls: list(n.calls, 1, 0), casters, animalsThere, loose }
}
for (const quality of qualities) {
  const p = await b.newPage({ viewport: { width: vw, height: vh } }); const errs = new Set(); p.on('pageerror', e => errs.add(e.message.slice(0, 400))); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 400)))
  await p.addInitScript(prepare)
  await p.route('http://piece.local/**', t => { const u = new URL(t.request().url()).pathname; if (u === '/') return t.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#000"><div id=root style="width:100vw;height:100vh"></div><script src=/a.js></script>' }); if (u === '/a.js') return t.fulfill({ contentType: 'text/javascript', body: r.outputFiles[0].text }); const f = repo + '/public' + u; return existsSync(f) ? t.fulfill({ body: readFileSync(f) }) : t.abort() })
  await p.goto('http://piece.local/?q=' + quality); await p.waitForFunction(() => window.s, null, { timeout: 300000 }); await p.waitForFunction(ids => ids.every(id => window.s.scene.getObjectByName(id)?.children.length), PLACES, { timeout: 300000, polling: 1000 }); await p.waitForLoadState('networkidle'); await p.waitForTimeout(+(process.env.WAIT || 4000))
  // Once round with everything drawn, so that every place has been put on the card and stood up; then the counters
  await p.evaluate(() => { for (let i = 0; i < 4; i++) { s.advance(T += 1 / 60); s.gl.render(s.scene, s.camera) } }); await p.evaluate(hook)
  console.log(`\n${quality}: ${await p.evaluate(() => { let k = 0; s.scene.traverse(o => o.isSkinnedMesh && o.visible && o.parent.visible && k++); return k })} skinned meshes on stage (per frame)`)
  console.log('spot   calls  triangles  skinned drawn  in shadow (skinned)  skeletons  bones sent  mixers  bones mixed  casters  loose  animal ms (all)')
  for (const [name, at, to] of VIEWS) {
    const m = await p.evaluate(measure, { at, to, steps: +(process.env.STEPS || 180), drawn: +(process.env.DRAWN || 8), animals: ANIMALS }), f = (v, w, d = 1) => v.toFixed(d).padStart(w)
    console.log(`${name.padEnd(5)}${f(m.calls, 7)}${f(m.tris / 1000, 10)}k${f(m.skinned, 15)}${f(m.shadowed, 11)} (${f(m.shadowedSkinned, 4)})   ${f(m.skeletons, 10)}${f(m.bones, 12)}${f(m.mixers, 8)}${f(m.mixed, 13)}${f(m.casters, 9, 0)}${f(m.loose, 7, 0)}${f(m.animalMs, 11, 3)} (${m.allMs.toFixed(3)})   ${m.most}`); if (process.env.DETAIL) console.log(`      drawn: ${m.drawnTris}\n      shadow: ${m.shadeTris}\n      calls: ${m.drawnCalls}`); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}-${quality}-${name}.png` }); if (process.env.LIST) console.log('      ' + m.who.join('\n      ') + '\n      into the shadow:\n      ' + m.shadeWho.join('\n      '))
  }
  console.log([...errs].join('\n') || 'no errors'); await p.close()
}
await b.close()
