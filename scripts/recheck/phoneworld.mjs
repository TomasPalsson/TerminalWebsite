// the whole hunt on a phone, with the thumbs: the stick walks up to the seven lights that are only found, Jump cracks the lake's ice, the use button tolls the bell,
// the look drag and the snowball button knock the tree's light down, the use button turns the telescope and starts the sledge, then the closing card, the map's two tabs
// and a start over from the notes tab, home. Every step says whether real controls did it or the walker was put there (TELEPORT); what thumbs cannot reach
// (getting to each place, waiting out the geyser) is teleported. At the HUD's busiest moments it takes a picture and lists anything on the screen lying on anything else.
// DEVICE='iPhone SE landscape' (any Playwright device; default Pixel 7), SHOTS=prefix for the pictures, SLOW=4 for a slow phone, URL=base (no /blob);
// HUNT=2 [SEED=n] plays a second hunt instead, in the layout read from window.__hunt (phoneHuntTwo.mjs)
import { chromium, devices } from 'playwright-core'
import { BROWSER } from './browser.mjs'
import { phoneSecondHunt } from './phoneHuntTwo.mjs'
const b = await chromium.launch(BROWSER), device = process.env.DEVICE || 'Pixel 7', phone = { ...devices[device], defaultBrowserType: undefined }, { width: w, height: h } = phone.viewport
const t00 = Date.now(), say = console.log; console.log = (...a) => say(`${Math.round((Date.now() - t00) / 1000)}s`, ...a)
const c = await b.newContext(phone), p = await c.newPage(), cdp = await c.newCDPSession(p); p.on('pageerror', e => console.log('ERR', e.message)); if (process.env.SLOW) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW })
await p.addInitScript(() => { window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, r) { const c = r.containerInfo; if (c?.getState?.().camera) window.__r3f = c } } })
// how long every "noted:" line stays readable on the screen, measured in the page (the pictures are a second apart)
await p.addInitScript(() => { const seen = window.__notes = []; let on = null; setInterval(() => { const t = [...document.querySelectorAll('p')].map(e => e.innerText).find(t => /^noted:/.test(t)) ?? null; if (t === on) return; const now = performance.now(); if (on) seen.at(-1).s = ((now - seen.at(-1).from) / 1000).toFixed(1); if (t) seen.push({ text: t.slice(0, 40), from: now }); on = t }, 100) })
const walkHint = () => p.evaluate(() => document.querySelector('[data-walk-hint]')?.dataset.walkHint ?? 'none')
await p.goto((process.env.URL || 'http://localhost:3000') + (process.env.P || '/blob')); await p.waitForTimeout(14000)
const name = process.env.SHOTS || 'pw', snap = n => p.screenshot({ path: `${import.meta.dirname}/shots/${name}-${n}.png` }), at = () => p.evaluate(() => { const c = __r3f.getState().camera; return [c.position.x, c.position.z, c.rotation.y].map(v => +v.toFixed(2)) })
const go = (x, z, tx, tz, ty = 0) => p.evaluate(([x, z, tx, tz, ty]) => { const c = __r3f.getState().camera; c.position.x = x; c.position.z = z; c.rotation.set(ty, Math.atan2(-(tx - x), -(tz - z)), 0, 'YXZ') }, [x, z, tx, tz, ty])
const drag = async (x, y, dx, dy, ms, id = 1) => { const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] }); await t('touchStart', x, y); for (let i = 1; i <= 8; i++) { await t('touchMove', x + dx * i / 8, y + dy * i / 8); await p.waitForTimeout(16) } await p.waitForTimeout(ms); await t('touchEnd') }
const line = () => p.evaluate(() => [...document.querySelectorAll('p')].map(e => e.innerText).find(t => t.startsWith('> ') && t.length > 3) ?? '(nothing said)')
const cracks = () => p.evaluate(() => { let n = -1; __r3f.getState().scene.traverse(o => { if (o.material?.uniforms?.uHits) n = o.material.uniforms.uCount.value }); return n })
const found = () => p.evaluate(() => /every light/.test(document.body.innerText) ? 12 : +(document.body.innerText.match(/(\d+)\/12 lights/)?.[1] ?? -1))
const caught = (had, ms = 20000) => p.waitForFunction(n => /every light/.test(document.body.innerText) || +(document.body.innerText.match(/(\d+)\/12 lights/)?.[1] ?? -1) > n, had, { timeout: ms }).then(() => true).catch(() => false)
// the 3D view's box, measured again once outside (the bars under it go): the stick is its left 45%, the look drag the rest, started high on the right, clear of the use button
const viewBox = () => p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height } })
let view = await viewBox(), stickAt, lookAt
const aim = () => { stickAt = [view.left + view.width * 0.2, view.top + view.height * 0.75]; lookAt = [view.left + view.width * 0.6, view.top + view.height * 0.25] }
aim()
// everything written over the world that could lie on something else: the top row, the line and its note, the thumbs' buttons, the closing card, the map's parts, the slow link
const overlaps = () => p.evaluate(() => {
  const box = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
  const shown = e => { const r = box(e); if (r.width < 1 || r.height < 1) return false; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false } return true }
  const top = [...document.querySelectorAll('.z-20.pointer-events-none button')].find(e => /^Map/.test(e.innerText))?.parentElement, hud = top?.closest('.z-20'), walkHint = [...document.querySelectorAll('.bottom-4.rounded-full')].filter(e => /thumb walks/.test(e.innerText)), thumbs = document.querySelector('[aria-label="Jump"]')?.closest('.flex-col')
  const card = [...document.querySelectorAll('button')].find(e => e.innerText === 'keep wandering')?.closest('.rounded-lg')
  const parts = [...(top?.querySelectorAll(':scope > span, :scope > button, :scope > a, p') ?? []), ...(hud?.querySelectorAll('canvas, [role=tablist], ul, p.text-center') ?? []), ...(thumbs?.querySelectorAll('button') ?? []), ...walkHint, card, ...[...document.querySelectorAll('a[href="/terminal"]')].filter(a => /slow/i.test(a.innerText))]
    .concat([...(hud?.querySelectorAll('button') ?? [])].filter(e => /start|scatter/.test(e.innerText)))
    .filter(e => e && shown(e) && !(e.tagName === 'P' && /^>?\s*$/.test(e.innerText.trim())))
  const nameOf = e => e.ariaLabel || (e.innerText || e.tagName).replace(/\s+/g, ' ').slice(0, 28)
  const out = parts.filter(e => { const r = box(e); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 }).map(e => `"${nameOf(e)}" off screen`)
  parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (!a.contains(b) && !b.contains(a) && hit(box(a), box(b))) out.push(`"${nameOf(a)}" on "${nameOf(b)}"`) }))
  return out.join('; ') || 'none'
})
// a picture at one of the HUD's busy moments, and what lies on what there
const busy = async (n, what) => { await snap(n); console.log(`[${n}] ${what} | overlaps: ${await overlaps()}`) }
const pointedButton = re => p.getByRole('button', { name: re }).filter({ visible: true }).first()
const tapUse = async (re, ms = 30000) => { const b = pointedButton(re); const there = await b.waitFor({ timeout: ms }).then(() => true).catch(e => console.log('  use button:', e.message.split('\n')[0])); return there ? b.tap({ timeout: 10000 }).then(() => true, e => console.log('  tap:', e.message.split('\n')[0])) : false }
console.log(device, `${w}x${h}`, '| 3D view', `${Math.round(view.width)}x${Math.round(view.height)}`)

// out of the door: the command line under the view is put away outside, the slow link moves to the top row
await p.getByRole('button', { name: 'Outside' }).tap(); await p.waitForFunction(() => /lights/.test(document.body.innerText), null, { timeout: 180000 }); await p.waitForFunction(() => /fell tonight/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {})
const outside = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { view: `${Math.round(r.width)}x${Math.round(r.height)}`, commandLine: !!document.querySelector('[aria-label="Terminal command"]'), slow: [...[...document.querySelectorAll('a[href="/terminal"]')].filter(a => /slow/i.test(a.innerText))].map(a => a.innerText).join() || 'not offered' } })
view = await viewBox(); aim(); console.log('outside: 3D view', outside.view, '| command line under it:', outside.commandLine ? 'SHOWN' : 'put away', '| slow link:', outside.slow); await busy('1start', 'the goal'); console.log('walking hint before the thumbs did anything:', await walkHint())
// the stick from low in the middle of the left half, where the slow link used to lie on small phones
{ const v = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] }); const a0 = await at(); await drag(v[0] + v[2] * 0.3, v[1] + v[3] - 70, 0, -60, 2500); const a1 = await at(); console.log('stick from the low middle moved', Math.hypot(a1[0] - a0[0], a1[1] - a0[1]).toFixed(2), 'm') }
await drag(...lookAt, -90, 10, 50); console.log('looked', await at()); await p.waitForTimeout(1500); console.log('walking hint once walked and looked:', await walkHint()); await p.getByLabel('Throw a snowball').tap(); await p.waitForTimeout(250)

// the seven lights that are only found: put 3.6 m off (TELEPORT; the first 6 m, the elf rock's from the east), then the stick walks up to it; put right by it only if the stick does not get there
const WALK = [[6.1, 9.7], [-20, -16], [32, -19], [70.8, 61.5, 71.6, 61.5], [79.0, -20.3, 78.0, -20.3], [6.8, -32.8, 8.6, -32.6], [-56, -45]]
const walkUp = async ([x, z, sx = x + .8, sz = z + .8], i) => {
  const had = await found(), d = Math.hypot(sx - x, sz - z), [ux, uz] = [(sx - x) / d, (sz - z) / d], far = i === 0 ? 5.9 : 3.6
  await go(x + ux * far, z + uz * far, x, z, -.05); await p.waitForTimeout(600)
  if (i === 0) { await go(x + ux * 14, z + uz * 14, x, z, .05); await p.waitForFunction(() => /lights warm\b/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {}); await busy('2hint', `14 m off: ${await line()}`); await go(x + ux * far, z + uz * far, x, z, -.05); await p.waitForFunction(() => /\bhot\b/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(400); await busy('3hot', 'hot, the edge breathing') }
  let ok = false, drags = 0
  const eye = () => p.evaluate(() => { const c = __r3f.getState().camera.position; return [c.x, c.y, c.z].map(v => v.toFixed(2)).join(',') }), path = [await eye()]
  // the stick held forward, as a thumb would, for up to 15 s: where the walker is every second, until the light goes
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] })
  await t('touchStart', ...stickAt); for (let k = 1; k <= 8; k++) { await t('touchMove', stickAt[0], stickAt[1] - 60 * k / 8); await p.waitForTimeout(16) }
  for (drags = 1; drags <= 15 && !ok; drags++) { await p.waitForTimeout(1000); ok = (await found()) > had; path.push(await eye()) }
  await t('touchEnd')
  if (!ok) console.log('  the stick went (x,eye y,z)', path.join(' > '))
  const left = await p.evaluate(([x, z]) => { const c = __r3f.getState().camera; return Math.hypot(c.position.x - x, c.position.z - z).toFixed(1) }, [x, z])
  const walked = ok
  if (!ok) { await go(sx, sz, x, z - 1, .1); ok = await caught(had) }
  console.log(`light ${i + 1} at ${x},${z}:`, walked ? `walked up with the stick held ${drags - 1} s` : ok ? `stick stopped ${left} m off, TELEPORT the rest` : 'NOT caught')
}
// HUNT=2: the first light with the stick, then a whole second hunt in the layout the page deals (phoneHuntTwo.mjs); else the first hunt as below
const second = process.env.HUNT === '2'
if (second) await phoneSecondHunt({ p, cdp, go, found, caught, line, snap, tapUse, walkFirst: () => walkUp(WALK[0], 0), stick: () => stickAt, measure: async () => { view = await viewBox(); aim() } })
else for (const [i, spot] of WALK.entries()) await walkUp(spot, i)

// the lake: from right over the light frozen in its ice (TELEPORT), presses of Jump crack it free; one press from 5 m off is told to come closer
if (!second) { const had = await found(); await go(-10, 77, -10, 72, -.4); await p.waitForFunction(() => /a glow under the ice/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('lake:', await line())
  await p.getByLabel('Jump').tap(); await p.waitForFunction(() => /closer to the glow\. land/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); console.log('jump 5 m off:', await line())
  await go(-10.6, 73.2, -10, 72, -.5); await p.waitForTimeout(1000)
  for (let n = 1; n <= 5 && await found() === had; n++) { const y0 = await p.evaluate(() => __r3f.getState().camera.position.y); await p.getByLabel('Jump').tap(); const up = await p.waitForFunction(y => __r3f.getState().camera.position.y > y + 0.2, y0, { timeout: 30000 }).then(() => true).catch(() => false); await p.waitForFunction(n => { let c = 0; __r3f.getState().scene.traverse(o => { if (o.material?.uniforms?.uHits) c = o.material.uniforms.uCount.value }); return c >= n }, Math.min(3, n), { timeout: 30000 }).catch(() => {}); console.log('  jump', n, up ? 'left the ground' : 'did NOT leave the ground', '|', await cracks(), 'cracks') }
  console.log('ice light by the Jump button:', (await caught(had, 60000)) ? 'cracked free' : 'NOT caught') }

// the church bell (TELEPORT to its gateway), tolled with the use button: the use prompt, then the note under the line beside it
if (!second) { await go(-14.96, 0.92, -16.54, 0.72, .05); await pointedButton(/bell/i).waitFor({ timeout: 30000 }).catch(() => {}); await busy('4use', `use prompt: ${await pointedButton(/bell/i).count() ? 'bell' : 'none'}`)
  const there = await tapUse(/bell/i, 5000); await p.waitForFunction(() => /noted:/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(300); await busy('5note', `bell ${there ? 'tolled by the use button' : 'NO use button'}: ${await line()} / ${await p.evaluate(() => [...document.querySelectorAll('p')].map(e => e.innerText).find(t => /^noted:/.test(t)) ?? 'no note')}`) }

// the wood: put 6 m off facing a little wide and level (TELEPORT), the look drag turns onto the light up in the branches, the snowball button knocks it down
if (!second) { const [x, z, hh] = [57, 46, 4.8], had = await found(), [sx, sz] = [x + 5, z + 3], d = Math.hypot(x - sx, z - sz), off = 0.25, pitch = Math.atan2(hh - 1.6, d), TURN = 0.0046
  await go(sx, sz, x, z, 0); await p.evaluate(off => { __r3f.getState().camera.rotation.y += off }, off); await p.waitForTimeout(500)
  await drag(...lookAt, -off / TURN, pitch / TURN, 50); const r = await p.evaluate(() => { const c = __r3f.getState().camera; return [c.rotation.x, c.rotation.y] }); console.log('wood: look drag left the aim', ((r[1] - Math.atan2(-(x - sx), -(z - sz))) * 1).toFixed(3), 'rad off sideways,', (r[0] - pitch).toFixed(3), 'rad up/down |', await line())
  for (let i = 0; i < 8 && await found() === had; i++) { await p.getByLabel('Throw a snowball').tap(); await caught(had, 3000) }
  console.log('tree light by the snowball button:', (await found()) > had ? 'knocked down' : 'NOT caught') }

// star hill: the use button on the telescope calls the light down (TELEPORT to the telescope)
if (!second) { const had = await found(); await go(-27.3, 25.6, -29, 25, -.25); const ok = await tapUse(/telescope/i); console.log('telescope:', ok ? 'turned by the use button' : 'NO use button', '| stars light:', (await caught(had, 60000)) ? 'came down' : 'NOT caught') }

// the geyser: wait by its pool until it blows (TELEPORT there; standing still is the control)
if (!second) { const had = await found(); await go(62, 16, 75, 14, .12); await p.waitForTimeout(1500); console.log('geyser:', await line()); console.log('geyser light:', (await caught(had, +(process.env.GEYSER || 180000))) ? 'thrown up' : 'NOT caught') }

// the sledge last (TELEPORT onto it), started by the use button: its light races home part way down and it is the twelfth, so the closing card comes on the sledge
if (!second) { const had = await found(); await go(-58.5, 52.5, -60, 51, -.6); const ok = await tapUse(/sledge/i); console.log('sledge:', ok ? 'started by the use button' : 'NO use button', '| sledge light:', (await caught(had, +(process.env.RIDE || 300000))) ? 'rode home' : 'NOT caught') }

const card = await p.waitForFunction(() => /found in/.test(document.body.innerText), null, { timeout: 60000 }).then(() => true).catch(() => false); await p.waitForTimeout(800)
await busy('6card', `closing card: ${card ? await p.evaluate(() => [...document.querySelectorAll('div')].filter(d => /found in/.test(d.innerText)).sort((a, b) => a.innerText.length - b.innerText.length)[0]?.innerText.replace(/\n+/g, ' | ')) : 'NONE'}`)
console.log('found:', await found(), '| missing:', await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('terminal3d-scene'))?.lights ?? []; return ['cabin', 'campfire', 'spring', 'telescope', 'sledhill', 'lake', 'forest', 'elfrock', 'farm', 'cave', 'pier', 'lighthouse'].filter(i => !f.includes(i)).join() || 'none' }))
console.log('walking hint at the closing card:', await walkHint(), '| score line takes', await p.evaluate(() => { const e = [...document.querySelectorAll('p')].find(e => /found in/.test(e.innerText)); return e ? Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) : 0 }), 'line(s)')
await p.getByRole('button', { name: 'keep wandering' }).tap().catch(() => {})

// the map: the paper on one tab, the notes on the other, and starting over (asked twice) from the notes
await p.getByRole('button', { name: /^Map/ }).tap(); await p.waitForFunction(() => /notes/.test(document.body.innerText), null, { timeout: 20000 }); await p.waitForTimeout(600)
const tabs = await p.getByRole('tab').count(); await busy('7map', `map open, ${tabs ? 'tabs' : 'no tabs (all in one)'} | paper ${await p.evaluate(() => { const r = document.querySelector('.z-20 canvas')?.getBoundingClientRect(), t = document.querySelector('[role=tablist]')?.getBoundingClientRect(); return r ? `${Math.round(r.width)}x${Math.round(r.height)}${t?.height ? `, ${Math.round(r.top - t.bottom)} px under the tabs` : ''}` : 'none' })}`)
if (tabs) { await p.getByRole('tab', { name: /notes/ }).tap(); await p.waitForTimeout(500); await busy('8notes', `notes tab: ${await p.evaluate(() => [...document.querySelectorAll('li')].filter(l => /^\[[x ]\]/.test(l.innerText)).length)} notes`) }
{ const again = p.getByRole('button', { name: /start the hunt over/ }); if (await again.count()) { await again.tap(); await p.getByRole('button', { name: /scatter them all again/ }).tap(); console.log('started over from the map:', await p.waitForFunction(() => /0\/12 lights/.test(document.body.innerText), null, { timeout: 30000 }).then(() => true).catch(() => false)) } else console.log('start over: NOT on the map') }
await p.getByRole('button', { name: /^Map/ }).tap(); console.log(await p.locator('text=/\\d+ fps/').first().textContent().catch(() => 'no fps'))
await p.getByRole('button', { name: 'Terminal', exact: true }).tap(); await p.waitForTimeout(3000); console.log('home: command line back:', await p.locator('[aria-label="Terminal command"]').count() > 0); await snap('9home')
console.log('notes on the screen:', await p.evaluate(() => window.__notes.map(n => `"${n.text}…" ${n.s ?? 'still up'} s`).join('; ') || 'none'))
await b.close()
