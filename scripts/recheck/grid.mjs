// node grid.mjs out.png cols width a.png b.png ... : contact sheet
import { chromium } from 'playwright-core';
import { BROWSER } from './browser.mjs'
import { readFileSync } from 'fs'
const [out, cols, w, ...f] = process.argv.slice(2)
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: cols * w, height: 100 } })
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${f.map(x => `<img style="width:100%" src="data:image/png;base64,${readFileSync(x).toString('base64')}">`).join('')}`)
await p.waitForTimeout(300); await p.screenshot({ path: out, fullPage: true }); await b.close()
