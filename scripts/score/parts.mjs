import { hz } from './dsp.mjs'
import { Section, pluck } from './instruments.mjs'
import { bassDrum, bell, cymbal, drums, glock, gong, timpani } from './percussion.mjs'
import { BAR, BARS, BEAT, HARMONY, MELODY, chordAt, loudness, within } from './score.mjs'

/** Who plays what. Each part renders into a buffer of its own, so it can be balanced and sent to the hall by itself. */

const sec = (beat) => beat * BEAT
const tune = (section, out, notes, up = 0, opts = {}) =>
  // A hair longer than written, so the line is sung rather than typed
  notes.forEach(({ at, beats, note }) => section.note(out, note + up, sec(at), sec(beats) + 0.05, opts))

const pads = (section, out, spans, pick, opts = {}) =>
  HARMONY.filter((c) => within(c.at / 4, ...spans)).forEach((c) => {
    const notes = pick(c)
    notes.forEach((note, i) => section.note(out, note, sec(c.at), sec(c.beats) + 0.08, { gain: 1 / Math.sqrt(notes.length), ...(opts.divide ? { share: [i / notes.length, (i + 1) / notes.length] } : {}), ...opts }))
  })

/** The motor: sixteenths over the chord, leaning on the beat */
const FIGURE = [0, 2, 3, 2, 1, 2, 3, 2]
function motor(section, out, spans, up, random, level = 1) {
  for (let step = 0; step < BARS * 16; step++) {
    const bar = step / 16
    if (!within(bar, ...spans)) continue
    const { notes } = chordAt(step / 4)
    const lean = step % 4 === 0 ? 1 : step % 2 ? 0.55 : 0.7
    section.note(out, notes[FIGURE[step % 8]] + up, sec(step / 4), 0.1, { short: true, gain: level * lean * (0.92 + random() * 0.16), accent: step % 4 === 0 ? 0.25 : 0.05 })
  }
}

/** Eighths in the basement, with the gallop of two sixteenths before each half bar */
function engine(section, out, spans, up) {
  for (let step = 0; step < BARS * 16; step++) {
    if (!within(step / 16, ...spans) || !(step % 2 === 0 || step % 8 === 7)) continue
    section.note(out, chordAt(step / 4).root + up, sec(step / 4), 0.13, { short: true, gain: step % 8 === 0 ? 1 : 0.62, accent: step % 8 === 0 ? 0.35 : 0.08 })
  }
}

const MOVING = [[4, 18], [28, 38]]
const TUTTI = [[16, 20], [32, 40]]
const high = ({ notes }, lift) => notes.slice(1).map((n) => n + lift)

export const PARTS = {
  violins1: (s, out) => {
    pads(s, out, [[0, 4], [20, 28]], (c) => [c.notes[2] + 24, c.notes[3] + 12], { gain: 0.5, divide: true })
    pads(s, out, [[8, 16]], (c) => [c.notes[3] + 12], { gain: 0.55 })
    tune(s, out, MELODY.arrival, 12, { share: [0, 0.6] })
    tune(s, out, MELODY.arrival, 0, { share: [0.6, 1] })
    tune(s, out, MELODY.finalTheme, 12)
  },
  violins2: (s, out) => {
    pads(s, out, [[0, 4], [20, 28]], (c) => [c.notes[1] + 12, c.notes[2] + 12], { gain: 0.5, divide: true })
    tune(s, out, MELODY.arrival)
    tune(s, out, MELODY.finalTheme)
  },
  motorHigh: (s, out, random) => motor(s, out, [[6, 16], [28, 38]], 12, random),
  motorLow: (s, out, random) => motor(s, out, MOVING, 0, random),
  violas: (s, out) => pads(s, out, [[0, 4], [12, 28], [32, 40]], (c) => c.notes.slice(0, 2), { divide: true, gain: 0.8 }),
  cellos: (s, out) => {
    tune(s, out, MELODY.celloTheme)
    pads(s, out, [[0, 4], [16, 28], [32, 40]], (c) => [c.root + 12, c.root + 19], { divide: true, gain: 0.8 })
  },
  basses: (s, out) => pads(s, out, [[0, 28], [32, 40]], (c) => [c.root < 36 ? c.root : c.root - 12, c.root], { divide: true, gain: 0.9 }),
  engine: (s, out) => engine(s, out, [[8, 18], [28, 38]], 0),
  soloCello: (s, out) => tune(s, out, MELODY.soloCello),
  flute: (s, out) => tune(s, out, MELODY.flute),
  horns: (s, out) => {
    tune(s, out, MELODY.hornTheme)
    tune(s, out, MELODY.arrival, -12)
    pads(s, out, [[26, 28]], (c) => c.notes.slice(0, 3), { divide: true })
    tune(s, out, MELODY.finalTheme)
  },
  trumpets: (s, out) => {
    tune(s, out, MELODY.arrival)
    tune(s, out, MELODY.finalTheme.filter((n) => n.at >= 128))
  },
  trombones: (s, out) => pads(s, out, [[12, 20], [26, 40]], (c) => [c.root + 12, c.notes[0], c.notes[1], c.notes[2]], { divide: true, accent: 0.3 }),
  tuba: (s, out) => pads(s, out, [[14, 20], [27, 40]], (c) => [c.root], { accent: 0.25 }),
  women: (s, out) => {
    pads(s, out, [[0, 4], [12, 28], [28, 32]], (c) => high(c, 0), { divide: true, gain: 0.8 })
    pads(s, out, TUTTI, (c) => high(c, 12), { divide: true })
  },
  men: (s, out) => pads(s, out, [[2, 4], [14, 20], [24, 40]], (c) => [c.root + 12, c.notes[0], c.notes[1]], { divide: true }),
}

/** Parts that borrow another section's players */
export const PLAYED_BY = { motorHigh: 'violins2', motorLow: 'violas', engine: 'cellos' }

export function renderPart(name, out, random) {
  PARTS[name](new Section(PLAYED_BY[name] ?? name, random, loudness), out, random)
}

export function renderHarp(out, random) {
  const spans = [[0, 4], [20, 28]]
  for (let step = 0; step < BARS * 8; step++) {
    if (!within(step / 8, ...spans)) continue
    const { root, notes } = chordAt(step / 2)
    const run = [root + 12, notes[0], notes[1], notes[2], notes[3], notes[1] + 12, notes[2] + 12, notes[3]]
    pluck(out, random, run[step % 8], sec(step / 2) + random() * 0.012, { gain: step % 8 ? 0.5 : 0.75, pan: -0.35 })
  }
  // Sweeps up into the two big arrivals
  for (const bar of [16, 36]) {
    const { notes } = chordAt(bar * 4)
    const sweep = [0, 12, 24].flatMap((up) => notes.slice(0, 3).map((n) => n - 12 + up))
    sweep.forEach((n, i) => pluck(out, random, n, bar * BAR - 0.5 + i * 0.055, { gain: 0.5 + i * 0.05, pan: -0.35 }))
  }
}

const TIMPANI = { 38: 73.4, 34: 116.5, 41: 87.3, 36: 65.4, 43: 98, 33: 110, 40: 82.4, 35: 61.7 }

export function renderTimpani(out, random) {
  const hit = (beat, gain) => timpani(out, random, TIMPANI[chordAt(beat).root], sec(beat) + (random() - 0.5) * 0.01, gain)
  for (let bar = 8; bar < 38; bar++) {
    if (within(bar, [18, 28])) continue
    const gain = 0.35 + loudness(bar * BAR) * 0.6
    hit(bar * 4, gain)
    if (bar % 2) [2, 3, 3.5].forEach((b) => hit(bar * 4 + b, gain * 0.7))
  }
  const roll = (from, to, peak) => {
    for (let t = from; t < to; t += 0.072 + random() * 0.012) timpani(out, random, TIMPANI[chordAt(t / BEAT).root], t, peak * (0.12 + 0.88 * ((t - from) / (to - from)) ** 2) * (0.85 + random() * 0.3))
  }
  roll(14.5 * BAR, 16 * BAR - 0.04, 0.6)
  roll(17.5 * BAR, 18 * BAR - 0.04, 0.6)
  roll(26.5 * BAR, 28 * BAR - 0.04, 0.5)
  roll(35 * BAR, 36 * BAR - 0.04, 0.65)
  roll(37.5 * BAR, 38 * BAR - 0.04, 0.65)
  ;[16, 18, 36, 38].forEach((bar) => hit(bar * 4, 1.2))
}

/** Sixteenths on which the big drums fall, and how hard */
const BEATEN = [[0, 1], [3, 0.5], [6, 0.7], [8, 0.85], [11, 0.5], [12, 0.6], [14, 0.8], [15, 0.6]]

export function renderDrums(out, random) {
  for (let bar = 12; bar < 38; bar++) {
    if (within(bar, [18, 28])) continue
    const gain = 0.25 + loudness(bar * BAR) * 0.7
    BEATEN.forEach(([step, level]) => drums(out, random, bar * BAR + (step * BEAT) / 4, gain * level, step % 8 ? 1.2 : 1))
    bassDrum(out, random, bar * BAR, gain)
  }
  ;[16, 18, 36, 38].forEach((bar) => {
    drums(out, random, bar * BAR, 1.2, 0.8)
    bassDrum(out, random, bar * BAR, 1.25)
  })
}

export function renderMetal(out, random) {
  ;[[4, 2, 0.16], [8, 2.6, 0.3], [12, 2, 0.28], [16, 3.2, 0.8], [18, 1.6, 0.8], [28, 3, 0.55], [32, 2, 0.45], [36, 3.2, 0.85], [38, 1.6, 0.9]].forEach(([bar, swell, gain]) =>
    cymbal(out, random, bar * BAR, { swell, gain, pan: 0.3 })
  )
  ;[[16, 0.9], [17, 0.5], [18, 1], [32, 0.6], [36, 0.9], [37, 0.5], [38, 1]].forEach(([bar, gain]) => cymbal(out, random, bar * BAR, { ring: 4, gain, pan: -0.2 }))
  ;[[0, 0.35], [16, 0.8], [18, 1], [20, 0.25], [36, 0.8], [38, 1]].forEach(([bar, gain]) => gong(out, random, bar * BAR, gain))
}

export function renderBells(out, random) {
  ;[16, 18, 36, 38].forEach((bar) => bell(out, random, hz(chordAt(bar * 4).root + 24), bar * BAR, 0.9))
  ;[...MELODY.arrival, ...MELODY.finalTheme.filter((n) => n.at >= 144)].forEach(({ at, note }) => glock(out, random, hz(note + 12), sec(at), 0.55))
  // Northern lights: single high notes, far apart
  for (let beat = 0.5; beat < 16; beat += 1.5) glock(out, random, hz(chordAt(beat).notes[Math.floor(random() * 4)] + 24), sec(beat), 0.22)
  for (let beat = 80; beat < 108; beat += 2) glock(out, random, hz(chordAt(beat).notes[Math.floor(random() * 4)] + 24), sec(beat), 0.18)
}
