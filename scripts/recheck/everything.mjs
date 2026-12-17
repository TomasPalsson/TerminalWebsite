// touches every single touchable thing once, then starts every game and mashes its buttons; reports errors
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1600, height: 950 } }); const errs = new Set(); p.on('pageerror', e => errs.add('PAGE ' + e.message)); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 300)))
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
await p.goto((process.env.URL || 'http://localhost:3000') + '/blob.html'); await p.waitForTimeout(24000)
const home = async () => { for (const [label, off] of [['Film', 0]]) void label, off; await p.getByRole('button', { name: 'default', exact: true }).click({ force: true, timeout: 2000 }).catch(() => {}); await p.waitForTimeout(250) }
const n = await p.evaluate(() => { window.__hits = []; __r3f.getState().scene.traverse(o => { if (o.isMesh && !o.visible && o.__r3f?.handlers?.onClick && o.__r3f.handlers.onPointerDown) __hits.push(o) }); return __hits.length })
const names = []
for (let i = 0; i < n; i++) {
  const l = await p.evaluate(i => { const h = __hits[i].__r3f.handlers; h.onPointerOver({ stopPropagation() {} }); const e = [...document.querySelectorAll('div')]; h.onClick({ stopPropagation() {}, delta: 0 }); return new Promise(r => setTimeout(() => r([...document.querySelectorAll('div')].find(d => String(d.className).includes('transition-opacity'))?.textContent || '-'), 60)) }, i)
  names.push(l.split(' · ')[0]); await p.waitForTimeout(150)
  if (/Projector|Cine|Television|Gamepad/.test(l)) { await p.keyboard.press('Escape'); await p.waitForTimeout(250) }
  await home()
}
console.log(n, 'touched:', names.join(', ')); console.log([...errs].join('\n') || 'no errors'); errs.clear()
await p.keyboard.type('scene reset', { delay: 15 }); await p.keyboard.press('Enter'); await p.waitForTimeout(2500)
const games = 'pong snake blocks bricks invaders muncher rocks starfield racer runner puffin cavern hopper crossing trails defence lander stack herring twenty48 mines crates echo fourrow'.split(' '), fps = []
for (const g of games) { await p.keyboard.type('play ' + g, { delay: 12 }); await p.keyboard.press('Enter'); await p.waitForTimeout(2000)
  for (let i = 0; i < 14; i++) { const k = ['ArrowLeft', 'ArrowUp', 'Space', 'ArrowRight', 'ArrowDown'][i * 7 % 5]; await p.keyboard.down(k); await p.waitForTimeout(90 + i * 12); await p.keyboard.up(k) }
  await p.screenshot({ path: `${import.meta.dirname}/shots/g-${g}.png`, clip: { x: 300, y: 110, width: 1000, height: 800 } }); fps.push(parseInt(await p.locator('text=/\\d+ fps/').first().textContent()))
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(1300) }
console.log('games', games.length, 'fps', Math.min(...fps), '-', Math.max(...fps)); await p.keyboard.type('play list', { delay: 15 }); await p.keyboard.press('Enter'); await p.waitForTimeout(2000); await p.screenshot({ path: `${import.meta.dirname}/shots/g-zlist.png`, clip: { x: 300, y: 110, width: 1000, height: 800 } })
console.log([...errs].join('\n') || 'no errors'); await b.close()
