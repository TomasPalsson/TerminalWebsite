/**
 * "Úti": the second piece, for people walking in the snow under the lights. Sixty beats a minute, forty bars of
 * four, so exactly 160 seconds, and it is written to loop: the last chord is a suspension that the first one resolves.
 * D dorian (F lydian over the same notes), lifted a whole tone to E dorian at bar 28, then back by the same chord.
 */
import { makeRandom } from './dsp.mjs'

export const BEAT = 1
export const BAR = BEAT * 4
export const BARS = 40

/** Root in the bass, then the notes above it */
const CHORDS = {
  Dm9: [38, [53, 57, 60, 64]], G69: [43, [59, 62, 64, 69]], Am7: [45, [55, 60, 64, 69]], Fmaj7: [41, [57, 60, 64, 69]],
  Em7: [40, [55, 59, 62, 67]], Bm7: [35, [57, 62, 66, 69]], Asus4: [45, [55, 62, 64, 69]], Fl: [41, [57, 60, 64, 71]],
  Em9: [40, [55, 59, 62, 66]], Aadd9: [45, [61, 64, 69, 71]], F7m: [42, [57, 61, 64, 69]], Gl: [43, [59, 62, 66, 73]],
}

/** [bar, chord]: each lasts until the next */
const PROGRESSION = [
  [0, 'Dm9'], [6, 'G69'], [8, 'Am7'], [9, 'Fmaj7'], [10, 'Em7'], [11, 'Asus4'],
  [12, 'Fl'], [14, 'G69'], [15, 'Am7'], [16, 'Fl'], [18, 'G69'], [19, 'Em7'],
  [20, 'Dm9'], [22, 'G69'], [23, 'Am7'], [24, 'Fmaj7'], [26, 'Em7'], [27, 'Bm7'],
  [28, 'Em9'], [30, 'Aadd9'], [32, 'F7m'], [34, 'Gl'], [36, 'Em9'], [38, 'Asus4'], [39, 'Am7'],
]

/** { at, beats, name, root, notes } for every chord, in beats from the start */
export const HARMONY = PROGRESSION.map(([bar, name], i) => ({
  at: bar * 4, beats: ((PROGRESSION[i + 1]?.[0] ?? BARS) - bar) * 4, name, root: CHORDS[name][0], notes: CHORDS[name][1],
}))

export const chordAt = (beat) => HARMONY.find((c) => beat >= c.at && beat < c.at + c.beats) ?? HARMONY[HARMONY.length - 1]

/** [bar, beat, beats, note] */
const placed = (tune) => tune.map(([bar, beat, beats, note]) => ({ at: bar * 4 + beat, beats, note }))
const between = (notes, from, to, up = 0) => notes.filter((n) => n.at >= from * 4 && n.at < to * 4).map((n) => ({ ...n, note: n.note + up }))

/** The cello's song, the one to hum: a question (4-7), an answer that hangs on D (8-11), a lydian reach (12-19), the question again (20-23), the reach to the pivot (24-27), the lift (28-35), the way home (36-39) */
const SONG = placed([
  [4, 0, 2, 57], [4, 2, 1, 62], [4, 3, 1, 64], [5, 0, 3, 65], [5, 3, 1, 64], [6, 0, 2, 62], [6, 2, 1, 59], [6, 3, 1, 57], [7, 0, 2, 57], [7, 2, 1, 59],
  [8, 0, 1, 60], [8, 1, 1, 64], [8, 2, 2, 67], [9, 0, 2, 65], [9, 2, 1, 64], [9, 3, 1, 60], [10, 0, 3, 62], [10, 3, 1, 59],
  // D is held over the bar line into F lydian, where it is not a chord tone, and sinks to C two beats later
  [11, 0, 6, 62], [12, 2, 2, 60],
  [13, 0, 3, 69], [13, 3, 1, 67], [14, 0, 2, 67], [14, 2, 1, 64], [14, 3, 1, 62], [15, 0, 2, 64],
  [16, 0, 2, 65], [16, 2, 2, 69], [17, 0, 3, 71], [17, 3, 1, 69], [18, 0, 2, 67],
  [19, 0, 2, 67], [19, 2, 1, 64],
  [20, 0, 2, 57], [20, 2, 1, 62], [20, 3, 1, 64], [21, 0, 3, 65], [21, 3, 1, 64], [22, 0, 2, 62], [22, 2, 1, 59], [22, 3, 1, 57], [23, 0, 2, 57], [23, 2, 1, 60],
  [24, 0, 2, 65], [24, 2, 2, 69], [25, 0, 3, 72], [25, 3, 1, 69], [26, 0, 2, 71], [26, 2, 2, 67], [27, 0, 2, 69],
  [28, 0, 2, 59], [28, 2, 1, 64], [28, 3, 1, 66], [29, 0, 3, 67], [29, 3, 1, 66], [30, 0, 2, 64], [30, 2, 1, 61], [30, 3, 1, 59],
  // B is held out of A major into F# minor and sinks to A
  [31, 0, 2, 61], [31, 2, 4, 59], [32, 2, 2, 57],
  [33, 0, 2, 66], [34, 0, 3, 62], [34, 3, 1, 59], [35, 0, 2, 66], [35, 2, 2, 71],
  [36, 0, 2, 67], [36, 2, 2, 64], [37, 0, 2, 64], [37, 2, 2, 62],
  // D is held out of the suspended chord into A minor and sinks to C, which is the first chord's C
  [38, 0, 5, 62], [39, 2, 2, 60],
])

/** Calls across the water: a note up, a longer one held over the change; the cello rests while they sound (bars 15, 18, 27, 33) */
const CALLS = placed([[15, 2, 1, 64], [15, 3, 3, 69], [18, 2, 1, 62], [18, 3, 3, 55], [27, 2, 1, 62], [27, 3, 3, 66], [33, 2, 1, 61], [33, 3, 3, 66]])

/** Single high notes, far apart, always notes of the chord of the moment */
function stars() {
  const random = makeRandom(1740)
  const out = []
  for (let t = 1.5; t < BARS * 4 - 3; ) {
    const bar = t / 4
    const c = chordAt(t)
    // It rings for two seconds, so it must belong to the next chord as well when the chord changes under it
    const later = chordAt(t + 2.5)
    const fits = (n) => [later.root, ...later.notes].some((m) => (m - n) % 12 === 0)
    const choices = [c.root, ...c.notes].flatMap((n) => [n + 24, n + 36, n + 48]).filter((n) => n >= 76 && n <= 96)
    const kept = choices.filter(fits)
    const pool = kept.length ? kept : choices
    out.push({ at: t, beats: 0.25, note: pool[Math.floor(random() * pool.length)] })
    // Thicker where the lights are brightest
    t += (bar >= 28 && bar < 36 ? 1.6 : 3.1) + random() * (bar >= 36 ? 4.5 : 2.6)
  }
  return out
}

export const MELODY = {
  soloCello: SONG,
  calls: CALLS,
  violinLift: between(SONG, 28, 36, 12),
  violinEcho: between(SONG, 22, 28, 12),
  stars: stars(),
}

/** How hard everyone plays: [bar, 0..1], from pp to mf. It ends where it begins. */
const SHAPE = [
  [0, 0.1], [3, 0.16], [6, 0.25], [11.9, 0.34], [12, 0.38], [16, 0.5], [19.9, 0.46], [20, 0.4], [24, 0.6], [27.9, 0.72],
  [28, 0.72], [32, 0.88], [35, 0.9], [36, 0.55], [38, 0.22], [40, 0.1],
]
export function loudness(seconds) {
  const bar = seconds / BAR
  const i = SHAPE.findIndex(([b]) => b > bar)
  if (i <= 0) return SHAPE[i < 0 ? SHAPE.length - 1 : 0][1]
  const [[b0, v0], [b1, v1]] = [SHAPE[i - 1], SHAPE[i]]
  return v0 + ((v1 - v0) * (bar - b0)) / (b1 - b0)
}

/** Bars in which a part plays */
export const within = (bar, ...spans) => spans.some(([a, b]) => bar >= a && bar < b)
