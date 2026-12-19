// what is downloaded, and when, on one visit through the door: every file with the second it came, whether the walker
// was indoors or out, and its size; the room's own files that came while outdoors are listed apart. Desktop.
//   URL=http://localhost:4189 [WAIT=13000 seconds at the desk before walking] [OUT=60000 ms outdoors] [BACK=20000 ms indoors again]
import { open, tools } from './visitCommon.mjs'
const { b, p, errs } = await open()
const { go, label, goOut, goneIn } = tools(p)
const t0 = Date.now(), files = []; let where = 'desk'
p.on('response', (r) => { const u = r.url(); if (!/\/(models|textures|audio)\//.test(u)) return; const w = where, s = Math.round((Date.now() - t0) / 1000); r.body().then((x) => files.push({ s, where: w, file: u.replace(/^https?:\/\/[^/]+/, ''), kB: Math.round(x.length / 1000) })).catch(() => {}) })
await p.goto((process.env.URL || 'http://localhost:4189') + '/blob'); await p.getByRole('button', { name: 'Explore' }).waitFor({ timeout: 120000 })
await p.waitForTimeout(+(process.env.WAIT || 13000)); where = 'walking in'
await p.getByRole('button', { name: 'Explore' }).click(); await p.waitForTimeout(2500); await go(-1.35, 3.9, -1.35, 5.2, -0.1)
let l = ''; for (let i = 0; i < 20 && !/Door/.test(l); i++) { await p.waitForTimeout(700); l = await label() }
await p.keyboard.press('e'); where = 'at the door'; if (!(await goOut())) console.log('never got out'); where = 'outdoors'
await p.waitForTimeout(+(process.env.OUT || 60000)); await p.keyboard.press('q'); await goneIn(); where = 'back in'
await p.waitForTimeout(+(process.env.BACK || 20000))
const room = (f) => !/\/(models|audio)\/world\/|\/textures\/scan-|uti\.mp3/.test(f.file)
const sum = (list) => (list.reduce((n, f) => n + f.kB, 0) / 1000).toFixed(2) + ' MB'
for (const w of ['desk', 'walking in', 'at the door', 'outdoors', 'back in']) {
  const list = files.filter((f) => f.where === w)
  console.log(`${w}: ${list.length} files, ${sum(list)} (room's own ${sum(list.filter(room))})`)
  list.filter(room).forEach((f) => console.log(`   ${f.s}s ${f.file} ${f.kB} kB`))
}
console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].join('\n') : 'no page errors'); await b.close()
