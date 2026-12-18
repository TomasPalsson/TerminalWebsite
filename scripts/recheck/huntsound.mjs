// The light hunt's sounds rendered off line by the browser's own audio engine: each written to shots/<name>.wav and
// measured: loudest eighth of a second A-weighted, peak, and the strongest pitch over time. Needs no server:
//   cd scripts/recheck && node huntsound.mjs [name ...]   (ping0.05 … ping1, chime1 … chime12, ice, break, bell; wind, step, drip to compare)
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build } from '../../node_modules/esbuild/lib/main.js'
import { BROWSER } from './browser.mjs'
const ROOT = new URL('../../', import.meta.url).pathname
const OUT = import.meta.dirname + '/shots'
const RATE = 48000
const ENTRY = `
import { resetAudioForTests } from './src/utils/audio'
import { sceneStore } from './src/components/terminal/sceneStore'
import { ping, catchChime, iceSings, iceBreaks } from './src/components/terminal/world/huntSound'
import { toll } from './src/components/terminal/world/places/churchSound'
import { strokes } from './src/components/terminal/world/places/churchBell'
import { setLayer, startWorldAudio } from './src/components/terminal/world/worldAudio'
import { playFx } from './src/utils/roomFx'
import { drip } from './src/components/terminal/world/places/springSound'
let stop
const S = { resetAudioForTests, sceneStore, sounds: {
  wind: [8, () => { stop?.(); stop = startWorldAudio(); setLayer('wind', 1) }, 'lasting'],
  step: [1, () => playFx('crunchSnow')],
  drip: [1, () => drip()],
  bell: [6, () => { for (const s of strokes()) toll(s.strength, 0, s.at) }],
  ice: [1.6, () => iceSings()],
  break: [1.6, () => iceBreaks()],
} }
for (const w of [0.05, 0.25, 0.5, 0.75, 1]) S.sounds['ping' + w] = [0.8, () => ping(w)]
for (let n = 1; n <= 12; n++) S.sounds['chime' + n] = [n === 12 ? 4 : 3, () => catchChime(n, 12)]
window.S = S
`
async function render(page, name) {
  const samples = await page.evaluate(async ([name, rate]) => {
    const { S } = window
    const [seconds, play, kind] = S.sounds[name]
    S.resetAudioForTests()
    const ctx = new OfflineAudioContext(1, rate * seconds, rate)
    Object.defineProperty(ctx, 'state', { get: () => 'running' })
    ctx.createMediaElementSource = () => ctx.createGain()
    window.AudioContext = function () { return ctx }
    window.Audio = function () { return { play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {} } }
    window.fetch = () => Promise.reject(new Error('off'))
    S.sceneStore.setState({ sound: true })
    play()
    const out = await ctx.startRendering()
    return Array.from(out.getChannelData(0))
  }, [name, RATE])
  return Float64Array.from(samples)
}
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]] }
  for (let len = 2; len <= n; len <<= 1) { const [wr, wi] = [Math.cos((2 * Math.PI) / len), -Math.sin((2 * Math.PI) / len)]; for (let i = 0; i < n; i += len) { let [cr, ci] = [1, 0]; for (let k = 0; k < len / 2; k++) { const [a, b] = [i + k, i + k + len / 2]; const [xr, xi] = [re[b] * cr - im[b] * ci, re[b] * ci + im[b] * cr]; [re[b], im[b], re[a], im[a]] = [re[a] - xr, im[a] - xi, re[a] + xr, im[a] + xi]; [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr] } } } }
function earGain(f) { const f2 = f * f; return (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)) * 1.2589 }
function weighed(x) { const n = 2 ** Math.ceil(Math.log2(x.length)); const [re, im] = [new Float64Array(n), new Float64Array(n)]; re.set(x); fft(re, im); for (let i = 0; i < n; i++) { const g = earGain((Math.min(i, n - i) * RATE) / n); re[i] *= g; im[i] *= -g } fft(re, im); return re.subarray(0, x.length).map((v) => v / n) }
const db = (v) => 10 * Math.log10(v + 1e-12)
function levels(x, from = 0) { const heard = weighed(x).subarray(Math.floor(from * RATE)); const win = RATE / 8, hop = RATE / 80; let loudest = 0; for (let i = 0; i + win <= heard.length; i += hop) { let s = 0; for (let k = i; k < i + win; k++) s += heard[k] * heard[k]; loudest = Math.max(loudest, s / win) } return { loudest: db(loudest), peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) } }
/** the strongest frequency in each slice: [t, Hz, dB] */
function track(x, slice = 0.05) { const n = 4096, out = []; for (let at = 0; at + n <= x.length; at += Math.floor(slice * RATE)) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); fft(re, im); let best = 0, bi = 0; for (let i = 2; i < n / 2; i++) { const m = re[i] ** 2 + im[i] ** 2; if (m > best) { best = m; bi = i } } // parabolic
    const m = (i) => Math.log(re[i] ** 2 + im[i] ** 2 + 1e-30); const d = (m(bi - 1) - m(bi + 1)) / (2 * (m(bi - 1) - 2 * m(bi) + m(bi + 1))); out.push([+(at / RATE).toFixed(2), +(((bi + d) * RATE) / n).toFixed(1), +db(best / (n * n / 16)).toFixed(1)]) } return out }
function wav(x, path) { const b = Buffer.alloc(44 + x.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40); for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); writeFileSync(path, b) }
const bundle = await build({ stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'iife', logLevel: 'error', define: { 'process.env.NODE_ENV': '"production"' } })
const browser = await chromium.launch(BROWSER)
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.route('**/*', (route) => route.fulfill({ body: '<!doctype html><title>hear</title>', contentType: 'text/html' }))
await page.goto('http://sounds.test/')
await page.addScriptTag({ content: bundle.outputFiles[0].text })
const names = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => Object.keys(window.S.sounds))
const result = {}
for (const name of names) {
  const x = await render(page, name)
  wav(x, `${OUT}/${name}.wav`)
  const lasting = await page.evaluate((n) => window.S.sounds[n][2], name)
  const l = levels(x, lasting ? 4 : 0)
  const tr = track(x).filter((r) => r[2] > -80)
  result[name] = { ...l, track: tr }
  const notes = [...new Set(tr.map((r) => Math.round(r[1])))].slice(0, 8)
  console.log(name.padEnd(10), `loudest ${l.loudest.toFixed(1)} dB(A)  peak ${l.peak.toFixed(3)} (${(20 * Math.log10(l.peak)).toFixed(1)} dBFS)  strongest Hz over time: ${tr.slice(0, 10).map((r) => r[1]).join(' ')}`)
}
writeFileSync(`${OUT}/measure.json`, JSON.stringify(result))
await browser.close()
