// ROOT ACCESS with a robot that aims (needs the ?arenabot hook in Arena.tsx): plays SECONDS of a normal run, then
// skips ahead to the late game with a strong build, then to the boss. Photos every SHOT s into shots/bot-*.png.
// P=/blob runs it on the dev server. URL=http://127.0.0.1:3001 SECONDS=40 SHOT=8 node arenabot.mjs
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'

const SECONDS = Number(process.env.SECONDS || 40)
const SHOT = Number(process.env.SHOT || 8)
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1400, height: 860 } })
const errs = new Set()
p.on('pageerror', (e) => errs.add(e.message))
p.on('console', (m) => m.type() === 'error' && errs.add(m.text().slice(0, 300)))
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob.html') + '?arenabot')
await p.waitForTimeout(12000)
if (process.env.NOFX) await p.getByRole('button', { name: /Effects/ }).first().click()
await p.keyboard.type('play root', { delay: 15 })
await p.keyboard.press('Enter')
await p.waitForTimeout(5000)
await p.mouse.click(700, 430)
await p.waitForTimeout(300)
await p.mouse.down()

// Points the aim at the nearest living enemy, leading a little for its speed
const aim = () => p.evaluate(() => {
  const run = window.__arena?.current
  const a = window.__aim
  if (!run || !a) return null
  const me = run.player
  let best = null
  let bd = 1e9
  for (const e of run.enemies) {
    if (e.dead) continue
    const d = Math.hypot(e.x - me.x, e.z - me.z)
    if (d < bd) [bd, best] = [d, e]
  }
  if (best) {
    const dx = best.x - me.x
    const dz = best.z - me.z
    a.yaw = Math.atan2(-dx, -dz)
    a.pitch = Math.atan2(best.y - me.y, Math.hypot(dx, dz))
  }
  const bad = run.enemies.filter((e) => !e.dead && ![e.x, e.y, e.z, e.yaw, e.flash, e.hp].every(Number.isFinite)).map((e) => e.kind + ':' + ['x', 'y', 'z', 'yaw', 'flash', 'hp'].filter((k) => !Number.isFinite(e[k])).join('/'))
  const badGems = run.gems.filter((g) => ![g.x, g.y, g.z, g.value].every(Number.isFinite)).length + run.shots.filter((g) => ![g.x, g.y, g.z, g.vx, g.vz].every(Number.isFinite)).length + run.bolts.filter((g) => ![g.x, g.y, g.z, g.vx, g.vy, g.vz].every(Number.isFinite)).length
  return { bad: [...new Set(bad)].join(','), badGems, yaw: Number.isFinite(a.yaw), pitch: Number.isFinite(a.pitch), t: run.t, lv: run.level, kills: run.kills, hp: Math.round(run.hp), alive: run.enemies.filter((e) => !e.dead).length, kinds: [...new Set(run.enemies.map((e) => e.kind))].join(','), over: run.over }
})

const jump = (to, build) => p.evaluate(([to, build]) => {
  const run = window.__arena.current
  run.t = to
  if (build) Object.assign(run.upgrades, build)
  run.hp = run.stats.maxHp
}, [to, build])

let shot = 0
let next = 0
async function play(seconds, tag) {
  const t0 = Date.now()
  let i = 0
  while (Date.now() - t0 < seconds * 1000) {
    const k = ['KeyA', 'KeyD'][Math.floor(i++ / 12) % 2]
    await p.keyboard.down(k)
    const s = await aim()
    await p.waitForTimeout(60)
    await p.keyboard.up(k)
    if (i % 4 === 0) await p.keyboard.press('Digit1')
    if (s?.over && tag !== 'end') {
      await p.keyboard.press('KeyR')
      // A new run waits for a click to take the mouse again
      await p.mouse.click(700, 430)
    }
    const t = (Date.now() - t0) / 1000
    if (t >= next) {
      await p.screenshot({ path: `${import.meta.dirname}/shots/bot-${String(shot++).padStart(2, '0')}-${tag}.png` })
      console.log(tag.padEnd(5), JSON.stringify(s), (await p.locator('text=/\\d+ fps/').first().textContent().catch(() => '')) || '')
      next = t + SHOT
    }
  }
  next = 0
}

await play(SECONDS, 'early')
await jump(235, { rapid: 5, multi: 5, heavy: 4, pierce: 3, cursor: 5, firewall: 2, bluescreen: 1, ping: 5, grep: 1, ddos: 1 })
await play(SECONDS, 'late')
await jump(296, null)
await play(SECONDS, 'boss')
// End the run on purpose to photograph the results screen and the shop
await p.evaluate(() => {
  const r = window.__arena.current
  Object.assign(r, { hp: 0.1, iframes: 0, revives: 0 })
  for (const e of r.enemies.filter((e) => !e.dead && e.kind !== 'boss').slice(0, 8)) Object.assign(e, { x: r.player.x, z: r.player.z, y: 0.5 })
})
for (let i = 0; i < 40 && !(await p.evaluate(() => window.__arena.current.over)); i++) {
  await p.evaluate(() => {
    const r = window.__arena.current
    Object.assign(r, { hp: Math.min(r.hp, 0.1), iframes: 0 })
    for (const e of r.enemies.filter((e) => !e.dead && e.kind !== 'boss').slice(0, 8)) Object.assign(e, { x: r.player.x, z: r.player.z, y: 0.5 })
  })
  await p.waitForTimeout(100)
}
console.log('over:', await p.evaluate(() => window.__arena.current.over))
await p.waitForTimeout(1500)
await p.screenshot({ path: `${import.meta.dirname}/shots/bot-99-results.png` })
await p.mouse.wheel(0, 2000)
await p.waitForTimeout(500)
await p.screenshot({ path: `${import.meta.dirname}/shots/bot-99-shop.png` })
await p.mouse.up()
console.log([...errs].join('\n') || 'no errors')
await b.close()
