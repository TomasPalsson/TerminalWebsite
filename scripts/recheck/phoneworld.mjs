// outside on a phone: button, stick, look, throw, map, home
import { chromium, devices } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const c = await b.newContext(devices['Pixel 7']), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', e => console.log('ERR', e.message)); if (process.env.SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW })
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(14000)
const snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/pw-${n}.png` }), at = () => p.evaluate(() => { const c = __r3f.getState().camera; return [c.position.x, c.position.z, c.rotation.y].map(v => +v.toFixed(2)) })
const drag = async (x, y, dx, dy, ms, id = 1) => { const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] }); await t('touchStart', x, y); for (let i = 1; i <= 8; i++) { await t('touchMove', x + dx * i / 8, y + dy * i / 8); await p.waitForTimeout(16) } await p.waitForTimeout(ms); await t('touchEnd') }
await p.getByRole('button', { name: 'Outside' }).tap(); await p.waitForFunction(() => /lights/.test(document.body.innerText), null, { timeout: 180000 }); await p.waitForTimeout(2500); console.log('start', await at()); await snap('1')
await drag(90, 560, 0, -60, 2500); console.log('walked', await at()); await drag(320, 450, -90, 10, 50); console.log('looked', await at()); await p.getByLabel('Throw a snowball').tap(); await p.waitForTimeout(250); await snap('2')
await p.getByRole('button', { name: /Map/ }).tap(); await p.waitForTimeout(500); await snap('3'); await p.getByRole('button', { name: /Map/ }).tap(); console.log(await p.locator('text=/\\d+ fps/').first().textContent())
await p.getByRole('button', { name: 'Terminal', exact: true }).tap(); await p.waitForTimeout(3000); await snap('4'); await b.close()
