// how long the door takes, and what it spends the time on. WARM=seconds walking indoors first
import { chromium } from 'playwright-core';
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'; import { readFileSync, readdirSync } from 'fs'
const b = await chromium.launch(BROWSER)
const c = await b.newContext({ viewport: { width: 1600, height: 950 } }), p = await c.newPage(), cdp = await c.newCDPSession(p)
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob.html')); await p.waitForTimeout(13000); await p.evaluate(() => { const l = window.__long = []; new PerformanceObserver(e => e.getEntries().forEach(x => l.push(Math.round(x.duration)))).observe({ entryTypes: ['longtask'] }) })
await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(1000 * +(process.env.WARM || 3)); console.log('long tasks while indoors (ms):', await p.evaluate(() => JSON.stringify(__long.splice(0))))
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start')
const t = Date.now(); await p.keyboard.press('q'); await p.waitForTimeout(0); await p.evaluate(() => 0); await p.getByRole('button', { name: 'Outside' }).click(); await p.waitForFunction(() => /\d+\/12 lights/.test(document.body.innerText), null, { timeout: 90000 }); console.log('door:', Date.now() - t, 'ms, long tasks', await p.evaluate(() => JSON.stringify(__long)))
const { profile } = await cdp.send('Profiler.stop'); const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map(n => [n.id, n])), parent = new Map(); profile.nodes.forEach(n => n.children?.forEach(k => parent.set(k, n.id)))
profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`; self.set(k, (self.get(k) || 0) + dt[i] / 1000) })
;[...self].sort((a, b) => b[1] - a[1]).slice(0, 22).forEach(([k, v]) => console.log(v.toFixed(0).padStart(6), 'ms', k))
// INCLUSIVE=1: time spent in each function and everything it called (our own chunks only), to find the builders
if (process.env.INCLUSIVE) {
  const total = new Map(), name = n => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`
  profile.samples.forEach((id, i) => { const seen = new Set(); for (let n = byId.get(id); n; n = byId.get(parent.get(n.id))) { if (!n.callFrame.url.includes('/chunks/')) continue; const k = name(n); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) || 0) + dt[i] / 1000) } } })
  console.log('--- inclusive'); ;[...total].sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([k, v]) => console.log(v.toFixed(0).padStart(6), 'ms', k))
}
await b.close()
