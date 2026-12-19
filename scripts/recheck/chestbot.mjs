// Photographs the chest: a chest next to the player (world view with pillar, tag and prompt), then E, then the
// opening ceremony at a few moments. URL=http://localhost:3001 P=/blob node chestbot.mjs   (needs the ?arenabot hook)
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'

const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1400, height: 860 } })
const errs = new Set()
p.on('pageerror', (e) => errs.add(e.message))
p.on('console', (m) => m.type() === 'error' && errs.add(m.text().slice(0, 300)))
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob.html') + '?arenabot')
await p.waitForTimeout(12000)
await p.keyboard.type('play root', { delay: 15 })
await p.keyboard.press('Enter')
await p.waitForTimeout(5000)
await p.mouse.click(700, 430)
await p.waitForTimeout(1500)
const shot = (n) => p.screenshot({ path: `${import.meta.dirname}/shots/chest-${n}.png` })
await p.evaluate(() => {
  const r = window.__arena.current
  r.gold = 500
  r.chestsBought = 3
  const c = r.chests[0]
  // 3.5 m ahead of the player, who starts looking at -z
  c.x = r.player.x
  c.z = r.player.z - 3.5
})
await p.waitForTimeout(800)
await shot('0-world')
await p.evaluate(() => { const a = window.__aim; a.pitch = 0 })
await p.evaluate(() => { const c = window.__arena.current.chests[0]; c.z = window.__arena.current.player.z - 1.8 })
await p.waitForTimeout(600)
await shot('1-prompt')
if (process.env.JACKPOT) await p.evaluate(() => { window.__arena.current.rng = (() => { let n = 0; return () => (n++ === 0 ? 0.01 : 0.5) })() })
await p.keyboard.press('KeyE')
console.log('ceremony:', await p.evaluate(() => JSON.stringify(window.__arena.current.ceremony)))
for (const [ms, n] of [[350, '2-shake'], [1100, '3-burst'], [700, '4-reel'], [900, '5-reel2'], [1500, '6-landed'], [1200, '7-more'], [2500, '8-more'], [3000, '9-done']]) {
  await p.waitForTimeout(ms)
  await shot(n)
}
await p.keyboard.press('Space')
await p.waitForTimeout(400)
console.log('after collect: ceremony', await p.evaluate(() => JSON.stringify(window.__arena.current.ceremony)))
await shot('10-after')
console.log([...errs].join('\n') || 'no errors')
await b.close()
