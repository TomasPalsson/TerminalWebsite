// How loud each sound outdoors is, made from noise against recorded: both are rendered by the browser's own audio
// engine, off line, and weighed the way an ear does (A-weighting). Needs no server and no graphics card:
//   cd scripts/recheck && CHROME=/path/to/chrome node loudness.mjs [name ...]
// `loudest` is the level of the loudest eighth of a second, `average` that of the whole stretch; both in dB.
// The last column is how much louder the recording is: the play gains in the code are set to keep it near 0.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build } from '../../node_modules/esbuild/lib/main.js'
import { BROWSER } from './browser.mjs'

const ROOT = new URL('../../', import.meta.url).pathname
const RATE = 48000

const ENTRY = `
import { playFx } from './src/utils/roomFx'
import { resetAudioForTests } from './src/utils/audio'
import { preloadRecordings } from './src/utils/recordings'
import { sceneStore } from './src/components/terminal/sceneStore'
import { playHorse } from './src/components/terminal/world/places/horsesSound'
import { baa } from './src/components/terminal/world/places/farmSound'
import { yip } from './src/components/terminal/world/places/foxSound'
import { playSong } from './src/components/terminal/world/places/whaleSound'
import { drip, bubbles } from './src/components/terminal/world/places/springSound'
import { dropSound } from './src/components/terminal/world/places/iceCaveSound'
import { dogSays } from './src/components/terminal/world/places/dogSound'
import { crackle } from './src/components/terminal/world/places/campfireSound'
import { setLayer, startWorldAudio } from './src/components/terminal/world/worldAudio'
let stop
const layer = (name) => () => { stop?.(); stop = startWorldAudio(); setLayer(name, 1) }
window.S = {
  resetAudioForTests, preloadRecordings, sceneStore,
  sounds: {
    step: [1, () => playFx('crunchSnow')],
    snort: [1.5, () => playHorse('snort', 1)],
    neigh: [2.5, () => playHorse('neigh', 1)],
    crunch: [1.5, () => playHorse('crunch', 1)],
    baa: [1.5, () => baa(1)],
    yip: [1.5, () => yip()],
    song: [22, () => playSong(3, 40)],
    drip: [1, () => drip()],
    bubbles: [2.5, () => bubbles()],
    caveDrop: [4, () => dropSound()],
    dogBark: [1.5, () => dogSays('bark', 1)],
    dogYip: [1, () => dogSays('yip', 1)],
    fire: [30, () => crackle(1, 0), 'often'],
    wind: [10, layer('wind'), 'lasting'],
    gusts: [10, layer('gusts'), 'lasting'],
    sea: [10, layer('sea'), 'lasting'],
  },
}
`

/** Renders one sound in the page and hands back the left channel. `recorded` decides whether the recordings may be fetched */
async function render(page, name, recorded) {
  const samples = await page.evaluate(async ([name, recorded, rate]) => {
    const { S } = window
    const [seconds, play, kind] = S.sounds[name]
    S.resetAudioForTests()
    const ctx = new OfflineAudioContext(2, rate * seconds, rate)
    Object.defineProperty(ctx, 'state', { get: () => 'running' })
    ctx.createMediaElementSource = () => ctx.createGain()
    window.AudioContext = function () { return ctx }
    window.Audio = function () { return { play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() {} } }
    window.fetch = recorded ? window.realFetch : () => Promise.reject(new Error('off'))
    S.sceneStore.setState({ sound: true })
    // What lasts starts as noise and is taken over by its recording when that arrives; the rest wait for theirs
    if (kind === 'lasting') play()
    await S.preloadRecordings()
    await new Promise((done) => setTimeout(done, 50))
    // The fire is told again and again that somebody is near, as the campfire does; the rest sound once, from the start
    if (kind === 'often') for (let t = 0; t < seconds; t += 0.5 + Math.random() ** 2 * 5.5) void ctx.suspend(Math.round(t * rate / 128) * 128 / rate).then(() => { play(); void ctx.resume() })
    else if (kind !== 'lasting') play()
    const out = await ctx.startRendering()
    return Array.from(out.getChannelData(0))
  }, [name, recorded, RATE])
  return Float64Array.from(samples)
}

/** In place, radix two */
function fft(re, im) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]]
  }
  for (let len = 2; len <= n; len <<= 1) {
    const [wr, wi] = [Math.cos((2 * Math.PI) / len), -Math.sin((2 * Math.PI) / len)]
    for (let i = 0; i < n; i += len) {
      let [cr, ci] = [1, 0]
      for (let k = 0; k < len / 2; k++) {
        const [a, b] = [i + k, i + k + len / 2]
        const [xr, xi] = [re[b] * cr - im[b] * ci, re[b] * ci + im[b] * cr]
        ;[re[b], im[b], re[a], im[a]] = [re[a] - xr, im[a] - xi, re[a] + xr, im[a] + xi]
        ;[cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr]
      }
    }
  }
}

/** How much an ear makes of a frequency, as a gain: the A curve, 1 at 1 kHz */
function earGain(f) {
  const f2 = f * f
  const a = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))
  return a * 1.2589
}

/** The samples as an ear hears them */
function weighed(x) {
  const n = 2 ** Math.ceil(Math.log2(x.length))
  const [re, im] = [new Float64Array(n), new Float64Array(n)]
  re.set(x)
  fft(re, im)
  for (let i = 0; i < n; i++) {
    const g = earGain((Math.min(i, n - i) * RATE) / n)
    re[i] *= g
    im[i] *= -g
  }
  // The forward transform of the conjugate is the way back
  fft(re, im)
  return re.subarray(0, x.length).map((v) => v / n)
}

const db = (v) => 10 * Math.log10(v + 1e-12)

/** Loudest eighth of a second and the average of the stretch, skipping `from` seconds at the start */
function levels(x, from = 0) {
  const heard = weighed(x).subarray(Math.floor(from * RATE))
  const [win, hop] = [RATE / 8, RATE / 80]
  let [loudest, total] = [0, 0]
  for (const v of heard) total += v * v
  for (let i = 0; i + win <= heard.length; i += hop) {
    let sum = 0
    for (let k = i; k < i + win; k++) sum += heard[k] * heard[k]
    loudest = Math.max(loudest, sum / win)
  }
  return { loudest: db(loudest), average: db(total / heard.length), peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) }
}

const bundle = await build({ stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'iife', logLevel: 'error', define: { 'process.env.NODE_ENV': '"production"' } })
const browser = await chromium.launch(BROWSER)
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('page error:', e.message))
await page.route('**/*', (route) => {
  const path = new URL(route.request().url()).pathname
  if (path.startsWith('/audio/world/')) return route.fulfill({ body: readFileSync(`${ROOT}public${path}`), contentType: 'audio/mpeg' })
  return route.fulfill({ body: '<!doctype html><title>loudness</title>', contentType: 'text/html' })
})
await page.goto('http://sounds.test/')
await page.evaluate(() => { window.realFetch = window.fetch })
await page.addScriptTag({ content: bundle.outputFiles[0].text })
const names = process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(() => Object.keys(window.S.sounds))
const show = (l) => `loudest ${l.loudest.toFixed(1)} average ${l.average.toFixed(1)} peak ${l.peak.toFixed(3)}`
console.log('sound'.padEnd(9), 'made from noise'.padEnd(46), 'recorded'.padEnd(46), 'recorded is louder by (loudest, average)')
for (const name of names) {
  const lasting = await page.evaluate((n) => window.S.sounds[n][2], name)
  // What lasts is weighed once it has settled; a recording takes a few seconds to fade in over the noise
  const from = lasting ? 5 : 0
  const [made, real] = [levels(await render(page, name, false), from), levels(await render(page, name, true), from)]
  console.log(name.padEnd(9), show(made).padEnd(46), show(real).padEnd(46), `${(real.loudest - made.loudest).toFixed(1)} dB, ${(real.average - made.average).toFixed(1)} dB`)
}
await browser.close()
