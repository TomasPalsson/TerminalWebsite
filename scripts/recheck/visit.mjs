// the real door both ways, three visits, activity outside, and what the graphics card holds after each
import { open, tools } from './visitCommon.mjs'
const { b, p, errs } = await open()
const T = tools(p), { at, go, label, state, lights, fps, snap, until, goOut, goneIn } = T
const URL = process.env.URL || 'http://localhost:4191'
await p.goto(URL + '/blob'); await p.getByRole('button', { name: 'Explore' }).waitFor({ timeout: 120000 }); await p.waitForTimeout(13000)
const rows = []; const note = async (name) => { const s = await state(); rows.push({ name, ...s }); console.log(name, JSON.stringify(s)) }
await note('desk, before anything'); await snap('v-0desk')
const getUp = async () => { await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(2500); console.log('up at', await at(), 'locked', await p.evaluate(() => !!document.pointerLockElement)) }
const toDoor = async () => { await go(-1.35, 3.9, -1.35, 5.2, -.1); for (let i = 0; i < 20; i++) { const l = await label(); if (/Door/.test(l)) return l; await p.waitForTimeout(700) } return label() }
const out = async (n) => { console.log('at the door:', await toDoor()); const t = Date.now(); await p.keyboard.press('e'); const ok = await goOut(); await p.waitForTimeout(6000); console.log(`visit ${n}: outside`, ok, 'after', Date.now() - t, 'ms at', await at(), await lights(), await fps()); await snap(`v-${n}out`); await note(`visit ${n}: outside, just arrived`) }
const inByDoor = async () => { await go(-1.35, 7.0, -1.35, 5.0, 0); let l = ''; for (let i = 0; i < 25 && !/go inside/.test(l); i++) { await p.waitForTimeout(700); l = await label() } console.log('at the cabin door:', l, await at()); await p.keyboard.press('e'); const ok = await goneIn(); await p.waitForTimeout(5000); console.log('indoors', ok, 'at', await at(), 'still walking:', await p.getByText(/Exploring/).count() > 0) }
const play = async () => {
  await go(1.5, 9.5, 5.2, 12.6, .02); await p.waitForTimeout(1500); for (let i = 0; i < 4; i++) { await p.keyboard.press('f'); await p.waitForTimeout(900) } await p.waitForTimeout(3000); await snap('v-snowballs')
  await p.keyboard.press('m'); await p.waitForTimeout(2500); console.log('map shows credits line:', await p.getByText(/Animals and recordings by other people/).count()); await snap('v-map'); await p.keyboard.press('m'); await p.waitForTimeout(1000)
  for (const [x, z] of [[6.5, -4.8], [-20, -16], [32, -19]]) { const had = await lights(); await go(x + .8, z + .8, x, z, .1); await until(h => (document.body.innerText.match(/\d+\/12 lights|every light is home/)?.[0] ?? null) !== h, had, 40000); console.log('light at', x, z, had, '->', await lights()) }
  await go(-58.5, 52.5, -60, 51, -.6); let l = ''; for (let i = 0; i < 20 && !/Sledge/.test(l); i++) { await p.waitForTimeout(700); l = await label() } console.log('sledge:', l); await p.keyboard.press('e'); await p.waitForTimeout(8000); const a = await at(); await p.keyboard.down('s'); for (let was = '', still = 0, n = 0; still < 3 && n < 200; n++) { await p.waitForTimeout(1200); const now = String(await at()); still = now === was ? still + 1 : 0; was = now } await p.keyboard.up('s'); console.log('rode', a, '->', await at()); await snap('v-sledge')
  // a walk past the animals so they are all drawn and moved at least once
  for (const [x, z] of [[31, 17], [15, 34], [52, 42], [6, -38]]) { await go(x + 6, z + 6, x, z, 0); await p.waitForTimeout(3500) } await snap('v-pier')
}
// visit 1: out by the door, straight back in by the cabin door, sit down, type
await getUp(); const start = await at(); await out(1); await inByDoor(); await note('home 1 (cabin door, still walking)'); await snap('v-1home-walking')
await p.keyboard.press('q'); await p.waitForTimeout(4000); console.log('sat down: walking', await p.getByText(/Exploring/).count() > 0, 'mouse free', await p.evaluate(() => !document.pointerLockElement)); await p.keyboard.type('whoami', { delay: 60 }); await p.keyboard.press('Enter'); await p.waitForTimeout(5000); await snap('v-1typed'); await note('home 1 (at the desk)')
// visit 2: things done outside, home by the Escape key
await getUp(); await out(2); await play(); await note('visit 2: outside, after playing'); await p.keyboard.press('Escape'); console.log('Escape: indoors', await goneIn()); await p.waitForTimeout(6000); await note('home 2 (Escape key)'); await snap('v-2home')
// visit 3: things done again, home as a real browser's Esc does it (the lock is dropped)
await getUp(); await out(3); await play(); await note('visit 3: outside, after playing'); await p.evaluate(() => document.exitPointerLock()); console.log('unlock: indoors', await goneIn()); await p.waitForTimeout(6000); await note('home 3 (pointer unlocked)'); await p.keyboard.type('help', { delay: 60 }); await p.keyboard.press('Enter'); await p.waitForTimeout(5000); await snap('v-3home-typed')
// visit 4: nothing done, to compare, home by the cabin door and the computer
await getUp(); await out(4); await note('visit 4: outside'); await inByDoor(); await go(start[0], start[2], start[0], start[2] - 1, 0); await p.keyboard.press('q'); await p.waitForTimeout(6000); await note('home 4'); await snap('v-4home')
console.log('start was', start); console.table(rows); console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no page errors'); await b.close()
