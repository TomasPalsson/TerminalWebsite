// loudness of each lasting sound, measured at the speakers (0..1)
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1200, height: 700 } }); const errs = []; p.on('pageerror', e => errs.push(e.message))
await p.addInitScript(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (d, ...r) { if (d === this.context.destination && !this.__tap) { const x = this.context; x.__an ||= Object.assign(x.createAnalyser(), { fftSize: 32768 }); this.__tap = 1; c.call(this, x.__an); window.__an = x.__an } return c.call(this, d, ...r) } })
await p.goto(process.env.URL + '/blob.html'); await p.waitForTimeout(13000)
const listen = async (name) => { let peak = 0, sum = 0; for (let i = 0; i < 8; i++) { await p.waitForTimeout(500); const r = await p.evaluate(() => { const a = new Float32Array(32768); window.__an?.getFloatTimeDomainData(a); let m = 0, s = 0; for (const v of a) { m = Math.max(m, Math.abs(v)); s += v * v } return [m, Math.sqrt(s / a.length)] }); peak = Math.max(peak, r[0]); sum += r[1] / 8 } console.log(name.padEnd(8), 'peak', peak.toFixed(3), 'average', sum.toFixed(4)) }
const run = async (c) => { await p.keyboard.type(c, { delay: 8 }); await p.keyboard.press('Enter') }
await listen('silence'); await run('scene music on'); await p.waitForTimeout(1500); await listen('music'); await run('scene music off'); await p.waitForTimeout(3000); await listen('off')
await run('scene goto cat'); await p.waitForTimeout(500); await listen('purr'); await p.keyboard.press('Escape'); await p.waitForTimeout(5000)
await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(2000); await listen('hearth'); console.log(errs.length ? errs : 'no errors'); await b.close()
