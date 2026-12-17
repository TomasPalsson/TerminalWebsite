// what answers to the pointer at the desk, then: sip, throw, photo, curtains, menu, games, walking hands
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1600, height: 950 } }); const errs = new Set(); p.on('pageerror', e => errs.add(e.message)); p.on('console', m => m.type() === 'error' && errs.add(m.text().slice(0, 300)))
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(14000)
const snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/touch-${n}.png` })
const label = () => p.evaluate(() => { const e = [...document.querySelectorAll('div')].find(d => d.className.includes?.('transition-opacity') && d.className.includes('opacity-100')); return e?.textContent || '' })
const spots = {}
const sweep = async (step = 40) => { for (let y = 130; y < 900; y += step) for (let x = 20; x < 1600; x += step) { await p.mouse.move(x, y); await p.waitForTimeout(12); const l = await label(); if (l) (spots[l] ||= []).push([x, y]) } }
await sweep(); console.log(Object.keys(spots).length, 'things at the desk:', Object.entries(spots).map(([k, v]) => `${k.split(' · ')[0]} ${v.length}`).join(', '))
const mid = k => { const e = Object.entries(spots).find(([n]) => n.startsWith(k)); return e?.[1][Math.floor(e[1].length / 2)] }
await snap('rest')
const tap = async k => { const m = mid(k); if (!m) return console.log('NO', k); await p.mouse.move(...m); await p.mouse.click(...m); await p.waitForTimeout(700) }
for (const k of ['Mug', 'Curtains', 'Oscilloscope', 'String']) await tap(k)
await p.waitForTimeout(1500); await snap('curtains'); await tap('Curtains').catch(() => {})
const m = mid('Mug') || mid('Floppy'); await p.mouse.move(...m); await p.mouse.down(); for (let i = 0; i < 12; i++) { await p.mouse.move(m[0] - i * 12, m[1] - i * 22); await p.waitForTimeout(16) } await snap('held'); for (let i = 0; i < 6; i++) { await p.mouse.move(m[0] - 130 - i * 70, m[1] - 260); await p.waitForTimeout(16) } await p.mouse.up(); await p.waitForTimeout(350); await snap('thrown')
await p.keyboard.type('scene tidy', { delay: 15 }); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); await tap('Camera'); await p.waitForTimeout(700); await snap('photo')
await p.getByRole('button', { name: 'Games' }).click(); await p.waitForTimeout(2600); await snap('menu')
await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); for (const k of ['ArrowLeft', 'Space', 'ArrowRight', 'ArrowRight', 'Space']) { await p.keyboard.press(k); await p.waitForTimeout(300) } await snap('game')
await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.mouse.move(1000, 560); await p.waitForTimeout(400); await snap('menu-mouse'); await p.keyboard.press('Escape'); await p.waitForTimeout(2500)
await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(1500); await p.keyboard.down('w'); await p.waitForTimeout(900); await p.keyboard.up('w'); await p.waitForTimeout(500); await snap('walk')
console.log('crosshair:', await p.locator('text=[E]').first().locator('..').textContent().catch(() => 'nothing')); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up(); await p.waitForTimeout(2500); console.log('walking after E:', await p.getByText('Exploring').count() > 0)
await p.keyboard.type('play list', { delay: 20 }); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await snap('list')
console.log('fps', await p.locator('text=/\\d+ fps/').first().textContent()); console.log([...errs].join('\n') || 'no errors'); await b.close()
