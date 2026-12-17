// per-frame cost: renders N frames back to back, then waits for the GPU. env: URL INIT W H
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 950) } })
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.goto(process.env.URL + '/blob.html'); await p.waitForTimeout(15000)
const T = { base: '()=>{}', ...(process.env.T ? JSON.parse(process.env.T) : {}) }
for (const [k, f] of Object.entries(T)) {
  await p.evaluate(`(${f})()`); await p.waitForTimeout(1500)
  console.log(k, await p.evaluate(async () => { const s = window.__r3f.getState(); s.setFrameloop('never'); await new Promise(r => setTimeout(r, 200)); const gl = s.gl.getContext(); const px = new Uint8Array(4); const fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let t = performance.now() / 1000; const run = n => { fin(); const a = performance.now(); for (let i = 0; i < n; i++) s.advance(t += 0.016); const c = performance.now(); fin(); return [(c - a) / n, (performance.now() - a) / n] }; run(20); const rs = [0,1,2,3].map(() => run(60)); s.setFrameloop('always'); const m = i => rs.map(r => r[i]).sort((x, y) => x - y)[1].toFixed(2); return `js ${m(0)} ms, total ${m(1)} ms` }))
}
await b.close()
