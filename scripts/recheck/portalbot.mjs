// Walks to the portal in the nook, photographs the view through it, then walks in. URL=http://localhost:3001
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await (await b.newContext({ viewport: { width: 1400, height: 850 } })).newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await p.goto((process.env.URL || 'http://localhost:3001') + '/blob?arenabot')
await p.waitForTimeout(14000)
await p.getByRole('button', { name: 'Explore' }).click()
await p.waitForTimeout(2000)
const put = (x, z, yaw) => p.evaluate(([x, z, yaw]) => { __cam.position.x = x; __cam.position.z = z; __cam.rotation.set(0, yaw, 0, 'YXZ') }, [x, z, yaw])
const shot = async (name) => { await p.waitForTimeout(600); await p.screenshot({ path: `shots/${name}.png` }) }
await put(-1.2, 4.6, Math.PI / 2 + 0.15); await shot('portal-1-room')
await put(-4.0, 4.3, Math.PI / 2); await shot('portal-2-near')
await put(-4.9, 4.6, Math.PI / 2 + 0.3); await shot('portal-3-close')
// One step forward, through the doorway, timing every frame (a long one is a visible hitch)
await p.evaluate(() => { const g = (window.__gaps = []); let last = performance.now(); const tick = (t) => { g.push(Math.round(t - last)); last = t; if (g.length < 400) requestAnimationFrame(tick) }; requestAnimationFrame(tick) })
await p.keyboard.down('KeyW'); await p.waitForTimeout(1200); await p.keyboard.up('KeyW')
await p.waitForTimeout(1500)
const gaps = await p.evaluate(() => window.__gaps)
console.log('worst frames (ms):', [...gaps].sort((a, b) => b - a).slice(0, 6).join(' '), '· frames:', gaps.length)
console.log('arena:', await p.evaluate(() => __scene.getState().arena))
await shot('portal-4-through')
console.log('errors:', errors.slice(0, 8))
await b.close()
