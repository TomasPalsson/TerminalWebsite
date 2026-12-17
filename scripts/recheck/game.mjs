// node game.mjs <id> <out.png> [script] : plays a game outside the room and saves a contact sheet of 8 moments
// script = comma list of steps "button:seconds" or "wait:seconds" (button held), default is a seeded button masher for 40 s
import { chromium } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { createRequire } from 'module'
const repo = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), dir = repo + '/src/components/terminal/games'
const { build } = createRequire(createRequire(repo + '/package.json').resolve('vite'))('esbuild')
const [id, out, script] = process.argv.slice(2)
const { outputFiles } = await build({ stdin: { contents: `import * as m from './${id}.ts'; import { seededRandom } from '../random'; window.def = Object.values(m).find(v => v?.create && v?.icon); window.seeded = seededRandom`, resolveDir: dir }, bundle: true, write: false, format: 'iife' })
const b = await chromium.launch(BROWSER)
const p = await b.newPage({ viewport: { width: 1320, height: 800 } }); p.on('pageerror', e => console.log('ERROR', e.message))
await p.setContent('<body style="margin:8px;background:#333;display:grid;grid-template-columns:repeat(4,320px);gap:6px;font:12px monospace;color:#fff">')
await p.addScriptTag({ content: outputFiles[0].text })
console.log(await p.evaluate(script => {
  const r = seeded(11), sounds = {}, game = def.create({ random: seeded(5), sfx: n => { sounds[n] = (sounds[n] || 0) + 1 } })
  const plan = script ? script.split(',').map(s => { const [k, t] = s.split(':'); return [k, +t] }) : null
  const total = plan ? plan.reduce((a, [, t]) => a + t, 0) : 40, frames = []
  const at = i => { if (!plan) return null; let t = i / 60; for (const [k, d] of plan) { if (t < d) return k; t -= d } return 'wait' }
  const held = new Set(); let last = null
  const shot = t => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; c.style.width = '320px'; const x = c.getContext('2d'); x.scale(2, 2); x.save(); game.draw(x); x.restore(); const d = document.createElement('div'); d.append(c, `${t.toFixed(1)}s score ${game.score} ${game.over || ''}`); document.body.append(d) }
  const n = total * 60, marks = new Set([0, .08, .2, .35, .5, .65, .82].map(k => Math.floor(k * n))); let i = 0, t0 = performance.now()
  for (; i < n && !game.over; i++) {
    if (marks.has(i)) shot(i / 60)
    const pressed = new Set()
    if (plan) { const k = at(i); held.clear(); if (k !== 'wait') { held.add(k); if (k !== last) pressed.add(k) } last = k }
    else if (r() < .1) { const k = ['up', 'down', 'left', 'right', 'a'][Math.floor(r() * 5)]; if (!held.delete(k)) { held.add(k); pressed.add(k) } }
    game.step({ held: new Set(held), pressed, pointer: null })
  }
  shot(i / 60)
  const ic = document.createElement('canvas'); ic.width = 192; ic.height = 144; ic.style.background = '#05080b'; const x = ic.getContext('2d'); x.scale(4, 4); def.icon(x); document.body.append(ic)
  return `${def.id}: ${(i / 60).toFixed(1)}s played, score ${game.score}, over ${game.over}, sounds ${JSON.stringify(sounds)}`
}, script)); await p.waitForTimeout(150); await p.screenshot({ path: out, fullPage: true }); await b.close()
