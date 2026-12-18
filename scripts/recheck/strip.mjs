// node strip.mjs <File> <Component> <out.png> "x,y,z>tx,ty,tz" [key=value ...] : one place from world/places alone, as a film strip
// Time is stepped by hand (frame loop off, clock and performance.now() driven by the script), so the motion is the same on
// any machine however slow, and with seed= the same on every run. Every k-th step is drawn into one contact sheet.
//   dt=0.0333 steps=240 every=10 cols=6 size=480,270   step length, how many, which are drawn, sheet columns, frame size
//   warm=1            seconds stepped before the first frame, not drawn          seed=1   Math.random is seeded with this
//   from=4            nothing is drawn before 4 s in (steps and each= still count from 0)
//   walk=x,z>x,z@1.4  the walker the animals see goes along this line at 1.4 m/s, through as many points as are given
//                     (there and back: x,z>x,z>x,z), and stops at the last; walk=x,z stands still. Without it the
//                     walker is the camera
//   follow=<js>       an Object3D or [x,y,z]: the view is then given from there ("3,1,0>0,0.5,0" = 3 m east, looking at it);
//                     from an Object3D it also turns with it (x its left, z its nose), so that is 3 m off its left side
//   touch=<label>  touch@2.5=<label>   touches what has this text in its label, at the start or 2.5 s in
//   run=<js>  run@2.5=<js>             runs a snippet in the page, at the start or 2.5 s in
//   each=<js>         evaluated after every step; the values go to <out>.json as [{ t, v }] (measure a hoof, a height)
//   video=<out.mp4>   draws every step and has ffmpeg join them
//   with=File:Component,File:Component   other places mounted alongside (the pier under the gulls, the farm round the cat)
//   fov=42            the lens of the picture, degrees: a small one zooms in on a paw from where the view stands
//   see=1             the walker is the camera of the picture, wherever follow= and look= take it, and the animals are
//                     as thrifty as outside: posed only in its sight, less often from far off (creatures/sight.ts).
//                     Without it every animal is posed on every step, whoever looks
//   look=<js>         [x,y,z] to look at instead of the view's own, asked every step: look='[20*Math.sin(t),1,20*Math.cos(t)]' turns
// A snippet sees: s (the r3f state: s.scene, s.camera = the walker), t (seconds), T0 (t at the first frame), groundAt(x, z), handles, perform, store, THREE,
// named(/regexp/) = the objects with such a name, at(object) = where it is in the world, [x, y, z]
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'; import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'fs'; import { execFileSync } from 'child_process'; import { tmpdir } from 'os'
const repo = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), world = repo + '/src/components/terminal/world', req = createRequire(repo + '/package.json')
const { build } = createRequire(req.resolve('vite'))('esbuild'); const [file, name, out, view, ...rest] = process.argv.slice(2)
const o = { dt: 1 / 30, steps: 240, every: 10, cols: 6, size: '480,270', warm: 1, seed: 1, from: 0 }, timed = []
for (const a of rest) { const i = a.indexOf('='), [k, at] = a.slice(0, i).split('@'), v = a.slice(i + 1); if (k === 'touch' || k === 'run') timed.push({ k, at: +(at || 0), v }); else o[k] = /^(dt|steps|every|cols|warm|seed|from|fov)$/.test(k) ? +v : v }
const extras = (o.with || '').split(',').filter(Boolean).map(e => e.split(':'))
const [vw, vh] = o.size.split(',').map(Number)
const contents = `import React, { Suspense } from 'react'; import { createRoot } from 'react-dom/client'; import { Canvas, useFrame } from '@react-three/fiber'; import * as THREE from 'three'
import { Wilderness } from './World'; import { TouchWorld } from '../touch/TouchWorld'; import { handles, perform } from '../touch/touches'; import { groundAt } from './terrain'; import { sceneStore } from '../sceneStore'; import { ${name} as Piece } from './places/${file}'
${extras.map(([f, c], i) => `import { ${c} as Extra${i} } from './places/${f}'`).join('\n')}
import { thrift } from './creatures/thrift'; thrift.on = ${!!o.see}
sceneStore.setState({ place: 'world', walk: true, quality: '${o.quality || 'high'}', sound: false }); Object.assign(window, { store: sceneStore, groundAt, handles, perform, THREE })
function Hold() { useFrame(() => {}, 1); return null }
function App() { const [on, set] = React.useState(false); window.setPiece = set; return <Canvas shadows dpr={1} frameloop="never" gl={{ antialias: true }} camera={{ fov: 42, near: 0.05, far: 40 }} onCreated={s => { window.s = s }}><fog attach="fog" args={['#05070a', 7, 16]} /><Hold /><Suspense fallback={null}><Wilderness>{on && <Suspense fallback={null}><Piece /></Suspense>}${extras.map((_, i) => `{on && <Suspense fallback={null}><Extra${i} /></Suspense>}`).join('')}<TouchWorld /></Wilderness></Suspense></Canvas> }
createRoot(document.getElementById('root')).render(<App />)`
const r = await build({ stdin: { contents, resolveDir: world, loader: 'tsx' }, bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error' }).catch(e => { console.log('BUILD FAILED\n' + e.message); process.exit(1) })
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: vw, height: vh } }); const errs = new Set(); p.on('pageerror', e => errs.add(e.message.slice(0, 500))); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 900)))
// The page's own clocks and dice: seconds are whatever the script says, and chance is the same every run
await p.addInitScript(seed => {
  let a = seed >>> 0; Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  window.T = 0; window.walkFrom = 1e9; performance.now = () => window.T * 1000
  window.named = re => { const l = []; s.scene.traverse(x => re.test(x.name) && l.push(x)); return l }
  window.at = x => { x.updateWorldMatrix(true, false); const e = x.matrixWorld.elements; return [e[12], e[13], e[14]].map(v => +v.toFixed(3)) }
  // Puts a camera where the view asks: "x,y,z>tx,ty,tz", from follow= when there is one, towards look= when there is one
  window.aim = (cam, view, follow, look) => {
    const [a, l] = view.split('>').map(q => q.split(','))
    let base = [0, 0, 0], sin = 0, cos = 1; if (follow) { const f = snippet(follow); base = f.isObject3D ? at(f) : f; if (f.isObject3D) { const e = f.matrixWorld.elements, n = Math.hypot(e[8], e[10]) || 1; sin = e[8] / n; cos = e[10] / n } }
    const num = q => [+q[0] * cos + +q[2] * sin + base[0], follow ? +q[1] + base[1] : q[1][0] === 'g' ? groundAt(+q[0], +q[2]) + +q[1].slice(1) : +q[1], +q[2] * cos - +q[0] * sin + base[2]]
    cam.position.set(...num(a)); cam.lookAt(...(look ? snippet(look) : num(l))); cam.updateMatrixWorld()
  }
  window.snippet = code => { let f; try { f = new Function('s', 't', 'return (' + code + ')') } catch { f = new Function('s', 't', code) } return f(s, T) }
}, o.seed)
await p.route('http://piece.local/**', t => { const u = new URL(t.request().url()).pathname; if (u === '/') return t.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#000"><div id=root style="width:100vw;height:100vh"></div><script src=/a.js></script>' }); if (u === '/a.js') return t.fulfill({ contentType: 'text/javascript', body: r.outputFiles[0].text }); const f = repo + '/public' + u; return existsSync(f) ? t.fulfill({ body: readFileSync(f) }) : t.abort() })
await p.goto('http://piece.local/'); await p.waitForFunction(() => window.s && window.setPiece); await p.evaluate(() => setPiece(true)); await p.waitForLoadState('networkidle'); await p.waitForTimeout(3000)
// One step: the walker goes on, time moves by dt, every useFrame runs; nothing is drawn (Hold has taken the drawing over)
const step = () => p.evaluate(({ dt, walk, each, see }) => {
  T += dt; if (see) aim(s.camera, ...see)
  if (walk) {
    const [l, v = 0] = walk.split('@'), q = l.split('>').map(c => c.split(',').map(Number)), far = i => Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1])
    let d = Math.max(0, (T - walkFrom) * v), i = 0; while (i < q.length - 2 && d > far(i)) d -= far(i++)
    const a = q[i], b = q[i + 1] || a, k = Math.min(1, d / ((q[i + 1] && far(i)) || 1)), x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k
    s.camera.position.set(x, groundAt(x, z) + 1.62, z); if (b !== a) s.camera.rotation.set(0, Math.atan2(a[0] - b[0], a[1] - b[1]), 0)
  }
  s.camera.updateMatrixWorld(); s.advance(T); return each ? snippet(each) : null
}, { dt: o.dt, walk: o.walk, each: o.each, see: o.see && [view, o.follow, o.look] })
// One picture, from the view asked for: the walker's own camera is left where the animals believe it is
const draw = () => p.evaluate(({ view, follow, look, walk, fov, see }) => {
  const cam = !see && (walk || follow || fov) ? (window.eye ||= s.camera.clone()) : s.camera; if (fov && cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix() }
  aim(cam, view, follow, look); s.scene.updateMatrixWorld(); s.gl.render(s.scene, cam); return s.gl.domElement.toDataURL('image/jpeg', 0.85)
}, { view, follow: o.follow, look: o.look, walk: o.walk, fov: o.fov, see: !!o.see })
const act = ({ k, v }) => p.evaluate(({ k, v }) => { if (k === 'run') return void snippet(v); const h = [...handles.values()].filter(h => h.touch.label.toLowerCase().includes(v.toLowerCase())); h.slice(0, 1).forEach(perform); return h.length ? null : 'nothing to touch called ' + v + ' among: ' + [...handles.values()].map(h => h.touch.label).join(' | ') }, { k, v }).then(m => m && console.log(m))
await draw(); for (let i = 0; i < Math.round(o.warm / o.dt); i++) await step()
await p.evaluate(() => { window.walkFrom = T; window.T0 = T })
const shots = [], film = [], values = []; timed.sort((x, y) => x.at - y.at)
for (let i = 0; i <= o.steps; i++) {
  const t = i * o.dt; while (timed.length && timed[0].at <= t + 1e-6) await act(timed.shift())
  if (i) { const v = await step(); if (o.each) values.push({ t: +t.toFixed(4), v }) }
  if (t >= o.from - 1e-6 && (o.video || i % o.every === 0)) { const jpg = await draw(); if (o.video) film.push(jpg); if (i % o.every === 0) shots.push({ t, jpg }) }
}
const labels = await p.evaluate(() => [...handles.values()].map(h => h.touch.label))
const g = await b.newPage({ viewport: { width: o.cols * vw, height: 100 } })
await g.setContent(`<body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(${o.cols},1fr);font:14px monospace;color:#22c55e">${shots.map(x => `<div style="position:relative"><img style="width:100%;display:block" src="${x.jpg}"><span style="position:absolute;left:4px;top:2px">${x.t.toFixed(2)}s</span></div>`).join('')}`)
await g.waitForTimeout(300); await g.screenshot({ path: out, fullPage: true }); await b.close()
if (o.each) writeFileSync(out.replace(/\.png$/, '') + '.json', JSON.stringify(values))
if (o.video) { const d = mkdtempSync(tmpdir() + '/strip-'); film.forEach((x, i) => writeFileSync(`${d}/${String(i).padStart(5, '0')}.jpg`, Buffer.from(x.split(',')[1], 'base64'))); try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(Math.round(1 / o.dt)), '-i', d + '/%05d.jpg', '-pix_fmt', 'yuv420p', o.video]) } catch (e) { console.log('no video: ' + e.message.split('\n')[0]) } rmSync(d, { recursive: true }) }
console.log(`${name}: ${shots.length} frames, ${o.steps} steps of ${(o.dt * 1000).toFixed(1)} ms = ${(o.steps * o.dt).toFixed(1)} s${o.each ? ', values in ' + out.replace(/\.png$/, '') + '.json' : ''}`); console.log('touch:', labels.join(' | ') || 'nothing'); console.log([...errs].join('\n') || 'no errors')
