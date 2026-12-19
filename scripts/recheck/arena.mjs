// ROOT ACCESS: jacks in with `play root`, plays like a lazy human (strafe, turn, hold fire, pick card 1), photographs
// the run every SHOT seconds and prints the HUD and fps. SECONDS=90 SHOT=15 node arena.mjs
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'

const SECONDS = Number(process.env.SECONDS || 60)
const SHOT = Number(process.env.SHOT || 15)
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1400, height: 860 } })
const errs = new Set()
p.on('pageerror', (e) => errs.add(e.message))
p.on('console', (m) => m.type() === 'error' && errs.add(m.text().slice(0, 300)))
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob.html'))
await p.waitForTimeout(12000)
await p.keyboard.type('play root', { delay: 15 })
await p.keyboard.press('Enter')
await p.waitForTimeout(5000)
await p.mouse.move(700, 430)
await p.mouse.down()
await p.mouse.up()
await p.waitForTimeout(400)
await p.mouse.down()

const hud = () => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').match(/LV \d+.{0,80}/)?.[0] ?? '')
const keys = ['KeyA', 'KeyW', 'KeyD', 'KeyS']
const t0 = Date.now()
let next = 0
let i = 0
while (Date.now() - t0 < SECONDS * 1000) {
  const k = keys[i++ % 4]
  await p.keyboard.down(k)
  for (let s = 0; s < 8; s++) {
    await p.mouse.move(700 + (s % 2 ? 40 : -10), 430 + (s % 3) * 2, { steps: 2 })
    await p.waitForTimeout(80)
  }
  await p.keyboard.up(k)
  if (i % 5 === 0) await p.keyboard.press('Shift')
  await p.keyboard.press('Digit1')
  const t = (Date.now() - t0) / 1000
  if (t >= next) {
    await p.screenshot({ path: `${import.meta.dirname}/shots/arena-${String(Math.round(t)).padStart(3, '0')}.png` })
    console.log(String(Math.round(t)).padStart(4), (await hud()).slice(0, 90), (await p.locator('text=/\\d+ fps/').first().textContent().catch(() => '')) || '')
    next += SHOT
  }
}
await p.mouse.up()
console.log([...errs].join('\n') || 'no errors')
await b.close()
