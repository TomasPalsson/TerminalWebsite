// which thing done outside leaves something on the graphics card: one thing a visit, counts taken on arriving the next time
import { open, tools } from './visitCommon.mjs'
import { textureDiff, textureSnapshot, watchTextures } from './texlog.mjs'
// ORDER=a,b,c picks the trips, REPEAT=2 does them twice over (a long run shows whether textures level off), TEXLOG=1 names every texture that came or went
const { b, p, errs } = await open()
const { at, go, label, state, lights, until, goOut, goneIn } = tools(p)
const texlog = !!process.env.TEXLOG
if (texlog) await watchTextures(p)
await p.goto((process.env.URL || 'http://localhost:4191') + '/blob'); await p.getByRole('button', { name: 'Explore' }).waitFor({ timeout: 120000 }); await p.waitForTimeout(+(process.env.FIRSTWAIT || 13000)); console.log('at the desk:', JSON.stringify(await state()))
const DO = {
  nothing: async () => {},
  snowballs: async () => { await go(1.5, 9.5, 5.2, 12.6, .02); await p.waitForTimeout(1500); for (let i = 0; i < 4; i++) { await p.keyboard.press('f'); await p.waitForTimeout(900) } await p.waitForTimeout(4000) },
  map: async () => { await p.keyboard.press('m'); await p.waitForTimeout(3000); await p.keyboard.press('m'); await p.waitForTimeout(1500) },
  light: async () => { const had = await lights(); const [x, z] = had?.startsWith('0') ? [6.1, 9.7] : [-20, -16]; await go(x + .8, z + .8, x, z, .1); await until(h => (document.body.innerText.match(/\d+\/12 lights/)?.[0] ?? null) !== h, had, 40000); console.log('light', had, '->', await lights()); await p.waitForTimeout(5000) },
  sledge: async () => { await go(-58.5, 52.5, -60, 51, -.6); let l = ''; for (let i = 0; i < 20 && !/Sledge/.test(l); i++) { await p.waitForTimeout(700); l = await label() } await p.keyboard.press('e'); await p.waitForTimeout(9000); console.log('riding at', await at()) },
  walk: async () => { await p.keyboard.down('w'); await p.waitForTimeout(6000); await p.keyboard.up('w'); await p.keyboard.press('Space'); await p.waitForTimeout(2000) },
  farm: async () => { await go(31 + 6, 17 + 6, 31, 17, 0); await p.waitForTimeout(6000) },
  horses: async () => { await go(15 + 6, 34 + 6, 15, 34, 0); await p.waitForTimeout(6000) },
  wood: async () => { await go(52 + 6, 42 + 6, 52, 42, 0); await p.waitForTimeout(6000) },
  pier: async () => { await go(6 + 6, -38 + 6, 6, -38, 0); await p.waitForTimeout(6000) },
}
const once = (process.env.ORDER || 'nothing,nothing,snowballs,map,light,sledge,walk,farm,horses,wood,pier,nothing').split(',')
const order = Array.from({ length: +(process.env.REPEAT || 1) }, () => once).flat(); let before = null, did = 'first time', seen = null; const arrivals = []
for (const what of order) {
  await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(2500); await go(-1.35, 3.9, -1.35, 5.2, -.1); let l = ''; for (let i = 0; i < 20 && !/Door/.test(l); i++) { await p.waitForTimeout(700); l = await label() }
  await p.keyboard.press('e'); if (!await goOut()) console.log('never got out'); await p.waitForTimeout(5000); const s = await state()
  console.log(`arrived: geo ${s.geo} tex ${s.tex}${texlog ? ` (live on the card ${await p.evaluate(() => window.__liveTextures.size)})` : ''}`, before ? `| after "${did}": geo ${s.geo - before.geo >= 0 ? '+' : ''}${s.geo - before.geo}, tex ${s.tex - before.tex >= 0 ? '+' : ''}${s.tex - before.tex}` : ''); before = s; did = what; arrivals.push(s.tex)
  if (texlog) { const now = await textureSnapshot(p); if (seen) { const d = textureDiff(seen, now); d.added.forEach(w => console.log('    + ' + w)); d.removed.forEach(w => console.log('    - ' + w)) } seen = now }
  await DO[what](); const e = await state(); console.log(`  did ${what}: geo ${e.geo} tex ${e.tex}`)
  await p.keyboard.press('q'); await goneIn(); await p.waitForTimeout(5000)
}
console.log('textures on each arrival:', arrivals.join(' '))
console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no page errors'); await b.close()
