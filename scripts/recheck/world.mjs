// node world.mjs <prefix> name=x,z,yawDeg[,pitchDeg[,height]] ... : photographs the world from standing height. env URL P SIZE=w,h
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const [prefix, ...views] = process.argv.slice(2), [w, h] = (process.env.SIZE || '1600,900').split(',').map(Number)
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = new Set(); p.on('pageerror', e => errs.add('PAGE ' + e.message.slice(0, 600))); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 900)))
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(13000)
await p.keyboard.type('scene outside', { delay: 15 }); await p.keyboard.press('Enter'); await p.waitForTimeout(+(process.env.WAIT || 6000))
await p.addStyleTag({ content: '.z-20,.z-30,nextjs-portal{display:none!important}' })
const clip = { x: 0, y: 115, width: w, height: h - 155 }
for (const v of views) {
  const [name, at] = v.split('='), [x, z, yaw, pitch = 0, up = 0] = at.split(',').map(Number)
  await p.evaluate(([x, z, yaw, pitch]) => { const c = __r3f.getState().camera; c.position.x = x; c.position.z = z; c.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ') }, [x, z, yaw, pitch]); await p.waitForTimeout(1300)
  if (up) { await p.evaluate(([x, z, yaw, pitch, up]) => { const s = __r3f.getState(); s.setFrameloop('never'); const c = s.camera; c.position.y += up; s.scene.updateMatrixWorld(); window.__t ||= performance.now() / 1000; }, [x, z, yaw, pitch, up]) }
  await p.screenshot({ path: `${import.meta.dirname}/shots/w-${prefix}-${name}.png`, clip }); if (up) await p.evaluate(() => __r3f.getState().setFrameloop('always'))
}
console.log(await p.locator('text=/\\d+ fps/').first().textContent(), [...errs].join('\n') || 'no errors'); await b.close()
