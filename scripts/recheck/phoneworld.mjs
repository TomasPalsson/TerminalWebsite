// outside on a phone: button, stick, look, throw, map, the lake's ice cracked with the Jump button and the light's arrival in the sky, the bell and its note, home
// DEVICE='iPhone SE landscape' (any Playwright device; default Pixel 7), SHOTS=prefix for the pictures, SLOW=4 for a slow phone
import { chromium, devices } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER), device = process.env.DEVICE || 'Pixel 7', phone = { ...devices[device], defaultBrowserType: undefined }, { width: w, height: h } = phone.viewport
const c = await b.newContext(phone), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', e => console.log('ERR', e.message)); if (process.env.SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW })
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(14000)
const name = process.env.SHOTS || 'pw', snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/${name}-${n}.png` }), at = () => p.evaluate(() => { const c = __r3f.getState().camera; return [c.position.x, c.position.z, c.rotation.y].map(v => +v.toFixed(2)) })
const go = (x, z, tx, tz, ty = 0) => p.evaluate(([x, z, tx, tz, ty]) => { const c = __r3f.getState().camera; c.position.x = x; c.position.z = z; c.rotation.set(ty, Math.atan2(-(tx - x), -(tz - z)), 0, 'YXZ') }, [x, z, tx, tz, ty])
const drag = async (x, y, dx, dy, ms, id = 1) => { const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] }); await t('touchStart', x, y); for (let i = 1; i <= 8; i++) { await t('touchMove', x + dx * i / 8, y + dy * i / 8); await p.waitForTimeout(16) } await p.waitForTimeout(ms); await t('touchEnd') }
const line = () => p.evaluate(() => [...document.querySelectorAll('p')].map(e => e.innerText).find(t => t.startsWith('> ') && t.length > 3) ?? '(nothing said)')
const cracks = () => p.evaluate(() => { let n = -1; __r3f.getState().scene.traverse(o => { if (o.material?.uniforms?.uHits) n = o.material.uniforms.uCount.value }); return n })
const found = () => p.evaluate(() => /every light/.test(document.body.innerText) ? 12 : +(document.body.innerText.match(/(\d+)\/12 lights/)?.[1] ?? -1))
// which of the things on the screen overlap: the thumbs' buttons against the pills, the line, the notes, the map
const overlaps = () => p.evaluate(() => {
  const box = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  const buttons = ['Jump', 'Throw a snowball'].map(l => document.querySelector(`[aria-label="${l}"]`)).filter(Boolean)
  const others = [...document.querySelectorAll('.z-20 p, .z-20 span.rounded-full, .z-20 button:not([aria-label]), .z-20 canvas, .z-20 ul, a.z-20')].filter(e => box(e).width > 0 && e.innerText !== '')
  const off = buttons.filter(e => { const r = box(e); return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight }).map(e => e.ariaLabel + ' off screen')
  return off.concat(buttons.flatMap(bt => others.filter(o => hit(box(bt), box(o))).map(o => `${bt.ariaLabel} over "${(o.innerText || o.tagName).slice(0, 30)}"`))).join('; ') || 'none'
})
console.log(device, `${w}x${h}`)
await p.getByRole('button', { name: 'Outside' }).tap(); await p.waitForFunction(() => /lights/.test(document.body.innerText), null, { timeout: 180000 }); await p.waitForFunction(() => /fell tonight/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('start', await at(), '| overlaps:', await overlaps()); await snap('1')
await drag(w * 0.2, h * 0.7, 0, -60, 2500); console.log('walked', await at()); await drag(w * 0.75, h * 0.5, -90, 10, 50); console.log('looked', await at()); await p.getByLabel('Throw a snowball').tap(); await p.waitForTimeout(250); await snap('2')
await p.getByRole('button', { name: /Map/ }).tap(); await p.waitForFunction(() => /notes/.test(document.body.innerText), null, { timeout: 20000 }); console.log('map open | overlaps:', await overlaps()); await snap('3'); await p.getByRole('button', { name: /Map/ }).tap(); console.log(await p.locator('text=/\\d+ fps/').first().textContent())
// the lake: from right over the light frozen in its ice, three presses of Jump crack it free; one press from 5 m off is told to come closer
{ const had = await found(); await go(-10, 77, -10, 72, -.4); await p.waitForFunction(() => /a glow under the ice/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('lake:', await line(), '| overlaps:', await overlaps()); await snap('4lake')
  await p.getByLabel('Jump').tap(); await p.waitForFunction(() => /closer to the glow\. land/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('jump 5 m off:', await line())
  await go(-10.6, 73.2, -10, 72, -.5); await p.waitForTimeout(1000)
  for (let n = 1; n <= 4 && await found() === had; n++) { const y0 = (await p.evaluate(() => __r3f.getState().camera.position.y)); await p.getByLabel('Jump').tap(); const up = await p.waitForFunction(y => __r3f.getState().camera.position.y > y + 0.2, y0, { timeout: 30000 }).then(() => true).catch(() => false); await p.waitForFunction(n => { let c = 0; __r3f.getState().scene.traverse(o => { if (o.material?.uniforms?.uHits) c = o.material.uniforms.uCount.value }); return c >= n }, Math.min(3, n), { timeout: 30000 }).catch(() => {}); console.log('  jump', n, up ? 'left the ground' : 'did NOT leave the ground', '|', await cracks(), 'cracks |', await line()) }
  const ok = await p.waitForFunction(n => +(document.body.innerText.match(/(\d+)\/12 lights/)?.[1] ?? -1) > n, had, { timeout: 60000 }).then(() => true).catch(() => false); const t = Date.now(); await snap('5ice'); console.log('ice light by the Jump button:', ok ? 'cracked free' : 'NOT caught')
  // it flies off the way the walker looks: the head up to see it arrive, with its ring, about 5.5 s after the catch
  await go(-10.6, 73.2, -10, 71, .3); for (const s of [4500, 6500]) { await p.waitForTimeout(Math.max(0, s - (Date.now() - t))); await snap(`5arrive-${s}`) } }
// the church bell, tolled with the use button: the note it ticks goes quietly under the terminal's line
{ await go(-14.96, 0.92, -16.54, 0.72, .05); const bell = p.getByRole('button', { name: /bell/i }); const there = await bell.waitFor({ timeout: 30000 }).then(() => true).catch(() => false); if (there) await bell.tap(); await p.waitForFunction(() => /noted:/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('bell:', there ? 'tolled' : 'no button', '|', await line(), '|', await p.evaluate(() => [...document.querySelectorAll('p')].map(e => e.innerText).find(t => /^noted:/.test(t)) ?? 'no note'), '| overlaps:', await overlaps()); await snap('7note') }
await p.getByRole('button', { name: 'Terminal', exact: true }).tap(); await p.waitForTimeout(3000); await snap('8home'); await b.close()
