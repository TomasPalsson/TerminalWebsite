// every way back from walking to the terminal: does typing reach the shell and is the camera home?
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
for (const way of (process.argv[2] || 'q,unlock,button,default').split(',')) {
  const p = await b.newPage({ viewport: { width: 1600, height: 950 } }); p.on('pageerror', e => console.log('ERR', e.message))
  await p.goto(process.env.URL + (process.env.P || '/blob.html')); await p.waitForTimeout(13000)
  await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(1500)
  const locked = await p.evaluate(() => !!document.pointerLockElement)
  const started = await p.getByText(/Exploring/).count() > 0
  await p.keyboard.down('w'); await p.waitForTimeout(700); await p.keyboard.up('w')
  if (way === 'q') await p.keyboard.press('q')
  if (way === 'unlock') { await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(600) }
  if (way === 'esc') await p.keyboard.press('Escape')
  if (way === 'button') { await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(300); await p.getByRole('button', { name: /Explor/ }).click({ timeout: 3000 }).catch(e => console.log('button blocked')) }
  if (way === 'default') { await p.evaluate(() => document.exitPointerLock()); await p.waitForTimeout(300); await p.getByRole('button', { name: 'default', exact: true }).click() }
  if (way === 'sit') { await p.keyboard.down('w'); await p.waitForTimeout(1500); await p.keyboard.up('w'); await p.waitForTimeout(300); await p.keyboard.press('e') }
  await p.waitForTimeout(2500); await p.keyboard.type('whoami', { delay: 40 }); await p.keyboard.press('Enter'); await p.waitForTimeout(1800)
  await p.screenshot({ path: `${import.meta.dirname}/shots/leave-${way}.png` })
  console.log(way, 'walking at first:', started, '| locked:', locked, '| still walking:', await p.getByText(/Exploring/).count() > 0, '| mouse free:', await p.evaluate(() => !document.pointerLockElement), '| overlay:', await p.getByText('Click to look around').count() > 0)
  await p.close()
}
await b.close()
