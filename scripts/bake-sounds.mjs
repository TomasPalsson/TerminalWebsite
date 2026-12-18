/**
 * Fetches the recordings listed in scripts/sounds.mjs and turns them into small .mp3 files in public/audio/world.
 * Needs ffmpeg with libmp3lame on the path.
 *
 *   node scripts/bake-sounds.mjs <cache dir> public/audio/world [key ...]
 *
 * Besides the sounds it writes, from the same list: `credits.json` and `CREDITS.md` beside them, and
 * `src/utils/recordingTable.ts`, which tells the player where each take lies in its file.
 *
 * A file of takes: the takes one after another with silence between, each at the same peak. A looping file: a stretch
 * whose end is folded into its beginning, with a little of the end before it and a little of the beginning after, so
 * that it loops between the two marks whatever a decoder adds at the front.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { SOUNDS, SOURCES } from './sounds.mjs'

const [cache, out, ...only] = process.argv.slice(2)
if (!cache || !out) throw new Error('usage: bake-sounds.mjs <cache dir> <out dir> [key ...]')

const TABLE = 'src/utils/recordingTable.ts'
const AGENT = 'Mozilla/5.0 (generic client)'
/** Silence before the first take and between takes, seconds */
const [LEAD, GAP] = [0.06, 0.16]
/** A slice starts this long before its take and runs this long past it: room for a decoder that shifts the sound */
const [EARLY, LATE] = [0.012, 0.045]
/** What a loop has before its start mark and after its end mark */
const ROLL = 0.25
const CROSSFADE = 1
/** Takes peak here; loops average here (and are held under the peak) */
const [PEAK, LOOP_RMS] = [0.7, 0.1]

async function download(source) {
  const file = `${cache}/${source.file}`
  if (existsSync(file) && statSync(file).size > 1000) return file
  const answer = await fetch(source.url, { headers: { 'User-Agent': AGENT } })
  if (!answer.ok) throw new Error(`${source.url}: ${answer.status}`)
  await writeFile(file, Buffer.from(await answer.arrayBuffer()))
  // Asked one at a time and not too fast
  await new Promise((done) => setTimeout(done, 400))
  return file
}

/** One stretch of a source as mono samples */
function decode(file, { from, seconds }, rate, clean) {
  const filters = ['aformat=channel_layouts=mono', clean].filter(Boolean).join(',')
  const args = ['-v', 'error', '-ss', String(from), '-t', String(seconds), '-i', file, '-af', filters, '-ar', String(rate), '-ac', '1', '-f', 'f32le', '-']
  const run = spawnSync('ffmpeg', args, { maxBuffer: 1 << 28 })
  if (run.status !== 0) throw new Error(`ffmpeg could not read ${file}: ${run.stderr}`)
  return new Float32Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.byteLength))
}

function encode(samples, rate, kbps, file) {
  const args = ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', `${kbps}k`, file]
  const run = spawnSync('ffmpeg', args, { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) })
  if (run.status !== 0) throw new Error(`ffmpeg could not write ${file}: ${run.stderr}`)
}

const peakOf = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const rmsOf = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
const scaled = (x, k) => x.map((v) => v * k)

/** Eases the ends so no cut clicks */
function faded(x, rate, fadeIn, fadeOut) {
  const [a, b] = [Math.floor(fadeIn * rate), Math.floor(fadeOut * rate)]
  return x.map((v, i) => v * Math.min(1, i / a) * Math.min(1, (x.length - 1 - i) / b))
}

/** Takes laid end to end; returns the samples and where each take is, in seconds */
function sprite(takes, rate) {
  const gap = Math.round(GAP * rate)
  const total = takes.reduce((n, t) => n + t.length + gap, Math.round(LEAD * rate))
  const all = new Float32Array(total)
  let at = Math.round(LEAD * rate)
  const slices = takes.map((take) => {
    all.set(take, at)
    const slice = [at / rate - EARLY, take.length / rate + EARLY + LATE]
    at += take.length + gap
    return slice.map((v) => Math.round(v * 1000) / 1000)
  })
  return { all, slices }
}

/** A stretch whose last second is folded into its first, so the end runs into the beginning without a seam */
function looped(x, rate) {
  const [fold, roll] = [CROSSFADE * rate, Math.round(ROLL * rate)]
  const length = x.length - fold
  const loop = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const k = i / fold
    loop[i] = i < fold ? x[i] * Math.sqrt(k) + x[length + i] * Math.sqrt(1 - k) : x[i]
  }
  const all = new Float32Array(length + roll * 2)
  all.set(loop.subarray(length - roll), 0)
  all.set(loop, roll)
  all.set(loop.subarray(0, roll), roll + length)
  return { all, marks: [ROLL, Math.round((length / rate) * 1000) / 1000] }
}

async function bake(key) {
  const { takes, loop, clean, rate = 44100, kbps = 64, fadeIn = 0.004 } = SOUNDS[key]
  const cuts = takes ?? [{ ...loop, seconds: loop.seconds + CROSSFADE }]
  const parts = []
  for (const c of cuts) parts.push(decode(await download(SOURCES[c.src]), c, rate, clean))
  const file = `${key}.mp3`
  const entry = { file }
  let samples
  if (takes) {
    const shaped = parts.map((p, i) => faded(p, rate, fadeIn, takes[i].fade)).map((p) => scaled(p, PEAK / peakOf(p)))
    const laid = sprite(shaped, rate)
    samples = laid.all
    entry.takes = laid.slices
  } else {
    const laid = looped(parts[0], rate)
    const level = Math.min(LOOP_RMS / rmsOf(laid.all), 0.95 / peakOf(laid.all))
    samples = scaled(laid.all, level)
    entry.loop = laid.marks
  }
  encode(samples, rate, kbps, `${out}/${file}`)
  entry.seconds = Math.round((samples.length / rate) * 1000) / 1000
  const used = [...new Set(cuts.map((c) => c.src))].map((s) => SOURCES[s])
  console.log(key.padEnd(11), `${entry.seconds}s`.padEnd(9), `${Math.round(statSync(`${out}/${file}`).size / 1024)} kB`.padEnd(7), `rms ${rmsOf(samples).toFixed(3)} peak ${peakOf(samples).toFixed(2)}`)
  return { key, entry, used }
}

/** The same shape as public/models/world/credits.json; `urls` has every page when a file is made of several */
const credit = ({ entry, used }) => ({
  file: entry.file,
  title: used.map((s) => s.title).join(', '),
  author: [...new Set(used.map((s) => s.author))].join('; '),
  licence: [...new Set(used.map((s) => s.licence))].join(', '),
  url: used[0].page,
  urls: used.map((s) => s.page),
})

const CREDITS_HEAD = `# Sounds of the world outside

Recordings baked by \`scripts/bake-sounds.mjs\` from the list in \`scripts/sounds.mjs\`: cut, cleaned of rumble, levelled
and made small. All are CC0 or in the public domain; thank you to the people who made them.

`

async function main() {
  await mkdir(cache, { recursive: true })
  await mkdir(out, { recursive: true })
  const keys = Object.keys(SOUNDS)
  const baked = []
  for (const key of keys) if (!only.length || only.includes(key)) baked.push(await bake(key))
  if (only.length) return console.log('only some were baked: the table and the credits were left as they were')
  const table = Object.fromEntries(baked.map((b) => [b.key, b.entry]))
  const pairs = (list) => `[${list.map(([a, b]) => `[${a}, ${b}]`).join(', ')}]`
  const lines = Object.entries(table).map(([key, e]) => `  ${key}: { file: '${e.file}', ${e.takes ? `takes: ${pairs(e.takes)}` : `loop: [${e.loop.join(', ')}]`}, seconds: ${e.seconds} },`)
  await writeFile(TABLE, `/** Written by scripts/bake-sounds.mjs: where each take, or the loop, lies in its file (seconds). Do not edit by hand. */\nexport const RECORDING_TABLE = {\n${lines.join('\n')}\n} as const\n`)
  const credits = baked.map(credit)
  await writeFile(`${out}/credits.json`, `${JSON.stringify(credits, null, 2)}\n`)
  const rows = credits.map((c) => `- \`${c.file}\`: ${c.title.split(', ').map((t) => `"${t}"`).join(', ')} by ${c.author}, ${c.licence}, ${[...new Set(c.urls)].join(' ')}`)
  await writeFile(`${out}/CREDITS.md`, `${CREDITS_HEAD}${rows.join('\n')}\n`)
  const bytes = baked.reduce((n, b) => n + statSync(`${out}/${b.entry.file}`).size, 0)
  console.log(`${baked.length} files, ${Math.round(bytes / 1024)} kB`)
}

await main()

// What was baked is asked for by an address that carries its bytes' version: bring the table up to date
const { writeAssetVersions } = await import('./asset-versions.mjs')
writeAssetVersions()
