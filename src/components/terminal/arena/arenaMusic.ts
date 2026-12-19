import { noise, osc, stepSeconds, stepsDue, type Chain } from './soundCore'

const BPM = 128
const LOOKAHEAD = 0.12
const TICK_MS = 25
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

/** Am F C G, one bar each: bass roots, and the three chord tones the arp cycles through */
const ROOTS = [33, 29, 36, 31]
const CHORDS = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]]
/** Lead melody per bar: [step in the bar, midi note] */
const LEAD: number[][][] = [
  [[0, 81], [3, 79], [6, 76], [8, 79], [12, 76]],
  [[0, 77], [3, 76], [6, 72], [8, 76], [12, 77]],
  [[0, 79], [3, 76], [6, 72], [8, 79], [10, 76]],
  [[0, 74], [3, 76], [6, 79], [8, 83], [12, 81]],
]

/** Fades a layer in over `width` of intensity once it passes `from` */
export const layerGain = (intensity: number, from: number, width = 0.1) => Math.max(0, Math.min(1, (intensity - from) / width))

/** Bass lowpass cutoff in Hz: dull until the lead arrives, then it opens */
export const bassCutoff = (intensity: number) => 350 + 2400 * layerGain(intensity, 0.4, 0.4)

export type Music = { intensity(level: number): void; restart(): void; stop(): void }

function kick(c: Chain, t: number) {
  osc(c, { type: 'sine', from: 150, to: 42, at: t, dur: 0.22, peak: 0.9, dest: c.music })
}

function bass(c: Chain, t: number, bar: number, step: number, level: number) {
  const f = midi(ROOTS[bar] + (step % 4 === 2 ? 12 : 0))
  const lp = c.ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = bassCutoff(level)
  lp.connect(c.music)
  // On the kick the bass swells in late, so it seems to duck under the drum
  osc(c, { type: 'sawtooth', from: f, at: t, dur: stepSeconds(BPM) * 1.8, peak: 0.45, attack: step % 4 === 0 ? 0.09 : 0.01, dest: lp })
}

function leadStep(c: Chain, t: number, bar: number, step: number, g: number) {
  const hit = LEAD[bar].find(([s]) => s === step)
  if (hit) osc(c, { type: 'square', from: midi(hit[1]), at: t, dur: stepSeconds(BPM) * 2.5, peak: 0.16 * g, dest: c.music })
}

/** Writes one 16th step: kick on beats, hats off the beat, bass on 8ths, arp on 16ths, lead on its notes */
function playStep(c: Chain, t: number, n: number, level: number) {
  const bar = Math.floor(n / 16) % 4
  const step = n % 16
  if (step % 4 === 0) kick(c, t)
  if (step % 2 === 0) bass(c, t, bar, step, level)
  const mid = layerGain(level, 0.35)
  if (mid > 0) {
    if (step % 4 === 2) noise(c, { at: t, dur: 0.05, peak: 0.25 * mid, filter: 'highpass', from: 7000, dest: c.music })
    const chord = CHORDS[bar]
    osc(c, { type: 'square', from: midi(chord[step % 3] + (step % 8 < 4 ? 12 : 24)), at: t, dur: stepSeconds(BPM) * 0.9, peak: 0.07 * mid, dest: c.music })
  }
  const hi = layerGain(level, 0.75)
  if (hi > 0) leadStep(c, t, bar, step, hi)
}

/** Lookahead scheduler: a 25 ms timer queues every step that starts in the next 0.12 s */
export function startMusic(c: Chain): Music {
  const dur = stepSeconds(BPM)
  let n = 0
  let level = 0
  let nextAt = c.ctx.currentTime + 0.05
  const timer = setInterval(() => {
    for (let k = stepsDue(nextAt, c.ctx.currentTime, LOOKAHEAD, dur); k > 0; k--) {
      playStep(c, nextAt, n, level)
      nextAt += dur
      n += 1
    }
  }, TICK_MS)
  return {
    intensity: (v) => { level = Math.max(0, Math.min(1, v)) },
    restart: () => { level = 0; n = 0 },
    stop: () => clearInterval(timer),
  }
}
