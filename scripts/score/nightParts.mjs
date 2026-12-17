import { hz } from './dsp.mjs'
import { Section, pluck } from './instruments.mjs'
import { celesta, cymbal, gong } from './percussion.mjs'
import { BAR, BARS, BEAT, HARMONY, MELODY, chordAt, loudness, within } from './night.mjs'

/** Who plays what in "Úti". Most sections rest for long stretches; that is where the air is. */

const sec = (beat) => beat * BEAT
const tune = (section, out, notes, up = 0, opts = {}) => notes.forEach(({ at, beats, note }) => section.note(out, note + up, sec(at), sec(beats) + 0.05, opts))

/** `late`: beats after the change before the part comes in, so that not every part moves on the bar line (never more than a quarter of the chord) */
const pads = (section, out, spans, pick, { late = 0, ...opts } = {}) =>
  HARMONY.filter((c) => within(c.at / 4, ...spans)).forEach((c) => {
    const notes = pick(c)
    const wait = Math.min(late, c.beats / 4)
    notes.forEach((note, i) => section.note(out, note, sec(c.at + wait), sec(c.beats - wait) + 0.1, { gain: 1 / Math.sqrt(notes.length), ...(opts.divide ? { share: [i / notes.length, (i + 1) / notes.length] } : {}), ...opts }))
  })

export const PARTS = {
  violins1: (s, out) => {
    pads(s, out, [[8, 20], [24, 38]], (c) => [c.notes[2] + 12, c.notes[3] + 12], { gain: 0.5, divide: true })
    tune(s, out, MELODY.violinLift)
  },
  violins2: (s, out) => {
    pads(s, out, [[12, 20], [26, 36]], (c) => [c.notes[1] + 12, c.notes[2] + 12], { gain: 0.5, divide: true, late: 1 })
    tune(s, out, MELODY.violinEcho, 0, { gain: 0.7 })
  },
  violas: (s, out) => pads(s, out, [[6, 14], [16, 22], [26, 38]], (c) => c.notes.slice(0, 2), { divide: true, gain: 0.8, late: 1 }),
  cellos: (s, out) => pads(s, out, [[10, 20], [26, 38]], (c) => [c.root + 12, c.root + 19], { divide: true, gain: 0.8 }),
  basses: (s, out) => pads(s, out, [[0, 40]], (c) => [c.root >= 43 ? c.root - 12 : c.root], { gain: 0.9 }),
  soloCello: (s, out) => tune(s, out, MELODY.soloCello),
  horns: (s, out) => {
    // The calls come at quiet bars but must carry over the fjord, so they are played well above the chords
    tune(s, out, MELODY.calls, 0, { gain: 3 })
    pads(s, out, [[30, 36]], (c) => c.notes.slice(0, 3), { divide: true, gain: 0.3 })
  },
  women: (s, out) => pads(s, out, [[2, 12], [14, 22], [26, 38]], (c) => c.notes.slice(1).map((n) => n + 12), { divide: true, gain: 0.8, late: 2 }),
}

export function renderPart(name, out, random) {
  PARTS[name](new Section(name, random, loudness), out, random)
}

/** Which beats of the bar the harp plucks: fewer where it is quiet, never the same bar twice running */
const HARP_BEATS = [[[0, 2], [2], [0, 2], [1, 3]], [[0, 1, 2], [0, 2], [0, 1, 2], [1, 2]]]

/** Plucked notes walking up and round the chord; a note that will still ring when the chord changes must belong to the next chord too */
export function renderHarp(out, random) {
  for (let beat = 0; beat < BARS * 4; beat++) {
    const bar = Math.floor(beat / 4)
    if (!within(bar, [2, 12], [14, 26], [28, 37])) continue
    if (!HARP_BEATS[bar < 8 ? 0 : 1][bar % 4].includes(beat % 4)) continue
    const { root, notes } = chordAt(beat)
    const later = chordAt(beat + 3)
    const run = [root + 12, ...notes]
    const fits = run.filter((n) => [later.root, ...later.notes].some((m) => (m - n) % 12 === 0))
    const pool = later === chordAt(beat) || !fits.length ? run : fits
    const gain = (beat % 4 ? 0.5 : 0.7) * (0.5 + loudness(beat))
    pluck(out, random, pool[(bar * 3 + (beat % 4)) % pool.length], sec(beat) + random() * 0.03, { gain, pan: -0.35 })
  }
  // One sweep up into the lift
  const { root, notes } = chordAt(28 * 4)
  ;[root, ...notes, root + 24, notes[1] + 12, notes[2] + 12].forEach((n, i) => pluck(out, random, n, 28 * BAR - 1.1 + i * 0.12, { gain: 0.45, pan: -0.35 }))
}

export function renderCelesta(out, random) {
  MELODY.stars.forEach(({ at, note }, i) => celesta(out, random, hz(note), sec(at), (0.8 + random() * 0.4) * (0.55 + loudness(at)), ((i * 5) % 9) / 5 - 0.8))
}

/** A cymbal rolled up to the lift at bar 28, the first of the two */
export function renderCymbal(out, random) {
  cymbal(out, random, 28 * BAR, { swell: 5.5, ring: 3.5, gain: 1, pan: 0.3 })
}

/** The second: a tam-tam as the way home begins at bar 36, its ring running on round the loop into the start */
export function renderGong(out, random) {
  gong(out, random, 36 * BAR, 1)
}

export const STRUCK = { harp: renderHarp, celesta: renderCelesta, cymbal: renderCymbal, gong: renderGong }

/** Loudness each part is brought to where it plays, in dB, how much of it goes to the hall, and how much dry is left (default: 0.45 of the send is taken off) */
export const MIX = {
  violins1: [-29, 0.55], violins2: [-31, 0.55], violas: [-30, 0.5], cellos: [-29, 0.5], basses: [-35, 0.4],
  soloCello: [-19.5, 0.55], horns: [-22, 0.9, 0.75], women: [-32, 0.95, 0.7],
  harp: [-29.5, 0.55], celesta: [-33, 0.75], cymbal: [-37, 0.6], gong: [-37, 0.7],
}
