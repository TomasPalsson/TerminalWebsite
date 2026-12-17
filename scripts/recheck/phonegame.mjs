// games on a phone: menu by tap, play with the on-screen pad, back out, type
import { chromium, devices } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await (await b.newContext(devices['Pixel 7'])).newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(process.env.URL + '/blob.html'); await p.waitForTimeout(14000)
const snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/pg-${n}.png` })
await snap('1rest'); await p.getByRole('button', { name: 'Games' }).tap(); await p.waitForTimeout(2800); await snap('2menu')
await p.getByRole('button', { name: 'right', exact: true }).tap(); await p.waitForTimeout(150); await p.getByRole('button', { name: 'right', exact: true }).tap(); await p.waitForTimeout(150); await p.getByRole('button', { name: 'a', exact: true }).tap(); await p.waitForTimeout(800); await p.getByRole('button', { name: 'left', exact: true }).tap(); await p.waitForTimeout(400); await snap('3game')
await p.getByRole('button', { name: 'Games', exact: true }).last().tap(); await p.waitForTimeout(500); await p.getByRole('button', { name: 'Terminal', exact: true }).tap(); await p.waitForTimeout(2500); await snap('4back'); await b.close()
