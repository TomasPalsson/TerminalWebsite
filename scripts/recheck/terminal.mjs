// the terminal up close: at rest, typing with a suggestion, long output, scrolled back
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const phone = process.argv[2] === 'phone'
const b = await chromium.launch(BROWSER)
const p = await b.newPage(phone ? { viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1600, height: 950 } })
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('console:', m.text().slice(0, 200)))
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(phone ? 14000 : 13500)
const snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/term-${phone ? 'phone-' : ''}${n}.png` })
await snap('rest')
if (phone) { await p.getByLabel('Terminal command').fill('help'); await p.waitForTimeout(2000); await snap('typing'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); await snap('help') }
else {
  await p.keyboard.type('hel', { delay: 60 }); await p.waitForTimeout(2000); await snap('typing')
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); await snap('help')
  await p.mouse.move(800, 450); await p.waitForTimeout(200); await p.mouse.wheel(0, -300); await p.waitForTimeout(300); await snap('scrolled')
  await p.keyboard.type('scene help', { delay: 30 }); await p.keyboard.press('Enter'); await p.waitForTimeout(2500); await snap('scene')
  await p.keyboard.type('ca', { delay: 30 }); await p.keyboard.press('Tab'); await p.waitForTimeout(1500); await snap('tab')
}
await b.close()
