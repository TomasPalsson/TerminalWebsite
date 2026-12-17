// node scripts/score/render.mjs [night] [out.mp3] : plays a score and records it. Needs ffmpeg. Takes about a minute.
// Without a name it is the first piece ("Norðurljós"); `night` is the second ("Úti"), which loops.
// --stems also prints how loud every part is, to balance the orchestra by.
import { spawnSync } from 'node:child_process'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RATE, convolve, db, filter, hall, makeRandom, stereo } from './dsp.mjs'

/** Loudness each part is brought to where it plays, in dB, and how much of it goes to the hall */
const MIX = {
  violins1: [-21, 0.5], violins2: [-23, 0.5], violas: [-26, 0.5], cellos: [-23, 0.45], basses: [-24, 0.35],
  motorHigh: [-27, 0.4], motorLow: [-26, 0.4], engine: [-25, 0.35], soloCello: [-22, 0.5], flute: [-25, 0.6],
  horns: [-20, 0.65], trumpets: [-23, 0.55], trombones: [-23, 0.55], tuba: [-26, 0.5],
  women: [-25, 0.8], men: [-26, 0.8], harp: [-29, 0.5], timpani: [-24, 0.55], drums: [-23, 0.5], metal: [-29, 0.5], bells: [-32, 0.7],
}

/** Loudness of the busiest tenth of a part, so rests do not count against it */
function level({ l, r }) {
  const hop = RATE / 4
  const parts = []
  for (let i = 0; i + hop < l.length; i += hop) {
    let sum = 0
    for (let j = i; j < i + hop; j++) sum += l[j] ** 2 + r[j] ** 2
    parts.push(sum / hop / 2)
  }
  parts.sort((a, b) => b - a)
  const top = parts.slice(0, Math.ceil(parts.length / 10))
  return 10 * Math.log10(top.reduce((a, b) => a + b, 0) / top.length + 1e-12)
}

/** Everything that differs between the pieces. `loop` pieces get the tail of the hall wrapped round into their start. */
async function load(name) {
  if (name === 'night') {
    const { BAR, BARS } = await import('./night.mjs')
    const { MIX, PARTS, STRUCK, renderPart } = await import('./nightParts.mjs')
    return { seconds: BARS * BAR, tail: 10, parts: PARTS, struck: STRUCK, mix: MIX, renderPart, loop: true, target: -18.1, bitrate: '112k', title: 'Úti', out: 'uti.mp3' }
  }
  const { PARTS, renderBells, renderDrums, renderHarp, renderMetal, renderPart, renderTimpani } = await import('./parts.mjs')
  const { BAR, BARS } = await import('./score.mjs')
  const struck = { harp: renderHarp, timpani: renderTimpani, drums: renderDrums, metal: renderMetal, bells: renderBells }
  return { seconds: BARS * BAR, tail: 4, parts: PARTS, struck, mix: MIX, renderPart, loop: false, target: -13.5, bitrate: '144k', title: 'Norðurljós', out: 'nordurljos.mp3' }
}

function mixDown(piece, stems) {
  const length = piece.seconds + piece.tail
  const dry = stereo(length)
  const wet = stereo(length)
  for (const name of [...Object.keys(piece.parts), ...Object.keys(piece.struck)]) {
    const stem = stereo(length)
    const random = makeRandom(name.length * 977 + name.charCodeAt(0))
    if (piece.struck[name]) piece.struck[name](stem, random)
    else piece.renderPart(name, stem, random)
    const [goal, send, cut = 0.45] = piece.mix[name]
    const gain = db(goal - level(stem))
    if (stems) console.log(name.padEnd(10), `gain ${(20 * Math.log10(gain)).toFixed(1)} dB`)
    // STEMS_DIR=/some/dir keeps every part, as left and right float32, for measuring who is heard in a solo
    if (process.env.STEMS_DIR) writeFileSync(join(process.env.STEMS_DIR, `${name}.f32`), Buffer.concat(['l', 'r'].map((side) => Buffer.from(stem[side].map((v) => v * gain).buffer))))
    for (const side of ['l', 'r']) {
      for (let i = 0; i < stem[side].length; i++) {
        dry[side][i] += stem[side][i] * gain * (1 - send * cut)
        wet[side][i] += stem[side][i] * gain * send
      }
    }
  }
  return { dry, wet }
}

/** Leaves the quiet parts alone and rounds off the peaks */
const limit = (v) => (Math.abs(v) < 0.6 ? v : Math.sign(v) * (0.6 + 0.38 * Math.tanh((Math.abs(v) - 0.6) / 0.38)))

/** What rang on past the end sounds again at the start, so the loop has no seam */
function wrap(x, length) {
  const y = x.slice(0, length)
  for (let i = length; i < x.length; i++) y[i % length] += x[i]
  return y
}

function master(piece, { dry, wet }) {
  const random = makeRandom(2026)
  const sides = ['l', 'r'].map((side) => {
    const x = convolve(wet[side], hall(random))
    for (let i = 0; i < x.length; i++) x[i] = x[i] * 0.95 + dry[side][i]
    const eq = filter(filter(filter(x, 'high', 28), 'peak', 320, 0.8, -1.5), 'highShelf', 7000, 0.7, 0.5)
    return piece.loop ? wrap(eq, Math.round(piece.seconds * RATE)) : eq
  })
  const loud = level({ l: sides[0], r: sides[1] })
  const gain = db(piece.target - loud)
  const end = sides[0].length
  if (piece.loop) return sides.map((x) => x.map((v) => limit(v * gain)))
  return sides.map((x) => x.map((v, i) => limit(v * gain) * Math.min(1, (end - i) / (RATE * 2.5))))
}

function save(piece, [l, r], path) {
  const pcm = Buffer.alloc(l.length * 4)
  for (let i = 0; i < l.length; i++) {
    pcm.writeInt16LE(Math.round(l[i] * 32700), i * 4)
    pcm.writeInt16LE(Math.round(r[i] * 32700), i * 4 + 2)
  }
  const dir = mkdtempSync(join(tmpdir(), 'score-'))
  const raw = join(dir, 'mix.raw')
  writeFileSync(raw, pcm)
  const { status, stderr } = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 's16le', '-ar', String(RATE), '-ac', '2', '-i', raw, '-c:a', 'libmp3lame', '-b:a', piece.bitrate, '-metadata', `title=${piece.title}`, path])
  rmSync(dir, { recursive: true })
  if (status !== 0) throw new Error(String(stderr))
}

const piece = await load(process.argv.includes('night') ? 'night' : 'nordurljos')
const out = process.argv.find((a) => a.endsWith('.mp3')) ?? new URL(`../../public/audio/${piece.out}`, import.meta.url).pathname
const mastered = master(piece, mixDown(piece, process.argv.includes('--stems')))
if (piece.loop) {
  const [l] = mastered
  const jump = (a, b) => Math.abs(l[a] - l[b])
  console.log(`loop seam: last to first sample ${jump(l.length - 1, 0).toFixed(5)}, typical step ${jump(1000, 1001).toFixed(5)}`)
}
save(piece, mastered, out)
console.log('wrote', out)
