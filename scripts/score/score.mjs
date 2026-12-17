/**
 * "Norðurljós": the music itself. Two bars last 6.5 seconds, exactly one shot of the room's film (see
 * src/components/terminal/film.ts), so every cut lands on a downbeat and the climax on its last shots.
 */

export const BEAT = 6.5 / 8
export const BAR = BEAT * 4
export const BARS = 40

/** Root in the bass, then the notes above it */
const CHORDS = {
  Dm: [38, [57, 62, 65, 69]], Bb: [34, [58, 62, 65, 70]], F: [41, [57, 60, 65, 69]], C: [36, [55, 60, 64, 67]],
  Gm: [43, [58, 62, 67, 70]], A: [33, [57, 61, 64, 69]], D: [38, [57, 62, 66, 69]], Em: [40, [59, 64, 67, 71]],
  G: [43, [59, 62, 67, 71]], Am: [33, [57, 60, 64, 69]], B: [35, [59, 63, 66, 71]], E: [40, [59, 64, 68, 71]],
}

/** Bar by bar; two chords share a bar where there are two */
const PROGRESSION = [
  'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A',
  'Dm', 'Bb C', 'D', 'D', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'Gm', 'B',
  'Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'B', 'C', 'D', 'E', 'E',
]

/** { at, beats, root, notes } for every chord, in beats from the start */
export const HARMONY = PROGRESSION.flatMap((bar, i) => {
  const names = bar.split(' ')
  return names.map((name, k) => ({ at: i * 4 + (k * 4) / names.length, beats: 4 / names.length, root: CHORDS[name][0], notes: CHORDS[name][1] }))
})

export const chordAt = (beat) => HARMONY.find((c) => beat >= c.at && beat < c.at + c.beats) ?? HARMONY[HARMONY.length - 1]

/** The theme, over eight bars: [bar, beat, beats, note] */
const THEME = [
  [0, 0, 1, 57], [0, 1, 2, 62], [0, 3, 1, 64],
  [1, 0, 2.5, 65], [1, 2.5, 0.5, 64], [1, 3, 1, 62],
  [2, 0, 1, 60], [2, 1, 1, 57], [2, 2, 2, 65],
  [3, 0, 2, 64], [3, 2, 1, 62], [3, 3, 1, 60],
  [4, 0, 1, 57], [4, 1, 2, 62], [4, 3, 1, 64],
  [5, 0, 1, 65], [5, 1, 1, 67], [5, 2, 2, 69],
  [6, 0, 2, 70], [6, 2, 1, 69], [6, 3, 1, 67],
  [7, 0, 2, 69], [7, 2, 1, 64], [7, 3, 1, 61],
]
/** Where it finally arrives: the theme's head, up over the top, into the major */
const ARRIVAL = [
  [0, 0, 1, 69], [0, 1, 2, 74], [0, 3, 1, 76],
  [1, 0, 1, 77], [1, 1, 1, 74], [1, 2, 1, 76], [1, 3, 1, 79],
  [2, 0, 4, 78], [3, 0, 2.5, 78],
]
/** Quiet song for one cello, answered by a flute */
const SONG = [
  [0, 0, 1.5, 62], [0, 1.5, 0.5, 60], [0, 2, 2, 58],
  [1, 0, 1, 57], [1, 1, 1, 60], [1, 2, 2, 65],
  [2, 0, 1.5, 64], [2, 1.5, 0.5, 62], [2, 2, 2, 60],
  [3, 0, 3, 62],
]
const ANSWER = [
  [0, 0, 1, 77], [0, 1, 1, 74], [0, 2, 2, 82],
  [1, 0, 1.5, 81], [1, 1.5, 0.5, 79], [1, 2, 2, 77],
  [2, 0, 1, 79], [2, 1, 1, 82], [2, 2, 2, 86],
  [3, 0, 2, 83], [3, 2, 2, 87],
]

const placed = (tune, bar, up = 0) => tune.map(([b, beat, beats, note]) => ({ at: (bar + b) * 4 + beat, beats, note: note + up }))

/** Who sings the tune, and when */
export const MELODY = {
  flute: [...placed([[0, 0, 2, 74], [0, 2, 1, 77], [0, 3, 1, 76], [1, 0, 3, 72]], 2), ...placed(ANSWER, 24)],
  soloCello: placed(SONG, 20, -12 + 12),
  // Horns first, then cellos with them, then everyone
  hornTheme: placed(THEME, 8),
  celloTheme: [...placed([[0, 0, 4, 50], [1, 0, 2, 53], [1, 2, 2, 50], [2, 0, 4, 48], [3, 0, 2, 52], [3, 2, 2, 55]], 4), ...placed(THEME.filter(([b]) => b >= 4), 8, 0)],
  arrival: placed(ARRIVAL, 16),
  // The last part hears it all again, a tone higher
  finalTheme: [
    ...placed(THEME.filter(([b]) => b < 6), 28, 2),
    ...placed([[0, 0, 2, 72], [0, 2, 1, 71], [0, 3, 1, 69], [1, 0, 2, 71], [1, 2, 1, 75], [1, 3, 1, 78]], 34),
    ...placed([[0, 0, 2, 79], [0, 2, 1, 76], [0, 3, 1, 79], [1, 0, 2, 78], [1, 2, 1, 81], [1, 3, 1, 78], [2, 0, 4, 80], [3, 0, 2.5, 80]], 36),
  ],
}

/** How hard everyone plays: [bar, 0..1] */
const SHAPE = [
  [0, 0.12], [2, 0.22], [4, 0.28], [7.8, 0.42], [8, 0.45], [12, 0.58], [14, 0.66], [15.9, 0.95], [16, 1], [18.4, 1], [19.9, 0.3],
  [20, 0.22], [24, 0.36], [26, 0.5], [27.9, 0.8], [28, 0.66], [32, 0.8], [35.9, 0.97], [36, 1], [38.6, 1], [40, 0.35], [42, 0.2],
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
