// photographs the first light caught and its arrival in the sky from where the walker stands, on the high tier with bloom: node flare.mjs <prefix>
// For a machine with no graphics card: the page is told it has one and the tier is pinned (high; low on a phone, DEVICE='Pixel 7'), and its clock runs SLOW times slower so a
// picture (seconds to take) lands within a second of the light's time; AT= seconds after the catch to photograph (it arrives at 5.5)
import { chromium, devices } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const prefix = process.argv[2] || 'x', OUT = process.env.OUT || `${import.meta.dirname}/shots`, SLOW = +(process.env.SLOW || 30)
const b = await chromium.launch(BROWSER), phone = process.env.DEVICE && { ...devices[process.env.DEVICE], defaultBrowserType: undefined }
const p = await (await b.newContext(phone || { viewport: { width: 1280, height: 760 } })).newPage()
p.on('pageerror', e => console.log('ERR', e.message.slice(0, 200)))
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.addInitScript(() => {
  for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) { const g = C.prototype.getParameter; C.prototype.getParameter = function (k) { return k === 0x9246 ? 'NVIDIA GeForce RTX 3070' : g.call(this, k) } }
  const real = performance.now.bind(performance); window.__slow = 1; let base = 0, at = 0
  performance.now = () => at + (real() - base) / window.__slow
  window.__setSlow = (s) => { at = performance.now(); base = real(); window.__slow = s }
  // The tier is pinned: stepping down asks where the tier stands in ['high', 'medium', 'low', 'minimal'], and is told one place higher
  const io = Array.prototype.indexOf
  Array.prototype.indexOf = function (x, ...r) { return io.call(this, x, ...r) - (this.length === 4 && this[0] === 'high' && this[3] === 'minimal' ? 1 : 0) }
})
await p.goto((process.env.URL || 'http://localhost:4185') + '/blob'); await p.waitForTimeout(13000)
if (phone) await p.getByRole('button', { name: 'Outside' }).tap(); else { await p.keyboard.type('scene outside', { delay: 15 }); await p.keyboard.press('Enter') }
await p.waitForFunction(() => /\d+\/12 lights/.test(document.body.innerText), null, { timeout: 240000 }); await p.waitForTimeout(4000); await p.evaluate(s => window.__setSlow(s), SLOW); await p.addStyleTag({ content: '[class*="bg-black/40"][class*="cursor-pointer"] { display: none !important }' })
const tier = () => p.evaluate(() => document.querySelector('[title^="quality"]')?.title)
const go = (x, z, tx, tz, ty = 0) => p.evaluate(([x, z, tx, tz, ty]) => { const c = __r3f.getState().camera; c.position.x = x; c.position.z = z; c.rotation.set(ty, Math.atan2(-(tx - x), -(tz - z)), 0, 'YXZ') }, [x, z, tx, tz, ty])
const clock = () => p.evaluate(() => __r3f.getState().clock.elapsedTime)
// before: the sky as it is, looking the way the light will fly (away from the cabin, out over the snowmen)
await go(3.5, 6.2, 4.3, 7.3, 0.3); await p.waitForTimeout(8000); console.log('tier', await tier() ?? '(status bar hidden)'); await p.screenshot({ path: `${OUT}/${prefix}-0before.png` })
await go(5.8, 9.3, 6.6, 10.4, 0.3)
await p.waitForFunction(() => /1\/12 lights/.test(document.body.innerText), null, { timeout: 120000 }); const c0 = await clock(); console.log('caught; tier', await tier())
const want = (process.env.AT || '5.3,5.7,6.1,6.6,7.3,8.5,10').split(',').map(Number)
for (const w of want) { while ((await clock()) - c0 < w) await p.waitForTimeout(300); const s = ((await clock()) - c0).toFixed(2); await p.screenshot({ path: `${OUT}/${prefix}-${s}s.png` }); console.log('shot at', s, 's', await tier()) }
await b.close()
