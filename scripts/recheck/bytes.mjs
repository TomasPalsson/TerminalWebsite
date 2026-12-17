import { chromium, devices } from 'playwright-core';
import { BROWSER } from './browser.mjs'
import zlib from 'zlib'
const b = await chromium.launch(BROWSER)
for (const d of ['desktop', 'Pixel 7']) { const c = await b.newContext(d === 'desktop' ? { viewport: { width: 1600, height: 950 } } : devices[d]); const p = await c.newPage(); let gz = 0; const fail = []; const jobs = []; const by = {}
 p.on('response', r => { if (!r.url().startsWith('http')) return; if (r.status() >= 400) fail.push(r.url()); jobs.push(r.body().then(x => { const n = /\.(js|css|html|json)/.test(r.url()) ? zlib.gzipSync(x).length : x.length; gz += n; const k = r.url().split('?')[0].split('.').pop(); by[k] = (by[k] || 0) + n }).catch(() => {})) })
 await p.goto(process.env.URL + '/blob.html'); await p.waitForTimeout(16000); await Promise.all(jobs); console.log(d, (gz / 1e6).toFixed(2), 'MB gzipped', fail, JSON.stringify(by)); await c.close() }
await b.close()
