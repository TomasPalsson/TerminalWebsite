/** Building blocks for rendering an orchestra from arithmetic: oscillators, filters, and the hall */

export const RATE = 44100
const TABLE = 2048
const MASK = TABLE - 1
const SINE = Float32Array.from({ length: TABLE }, (_, i) => Math.sin((i / TABLE) * Math.PI * 2))

/** Seeded, so the same script always gives the same recording */
export function makeRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
export const cents = (c) => 2 ** (c / 1200)
export const db = (d) => 10 ** (d / 20)
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const smooth = (t) => t * t * (3 - 2 * t)

export const stereo = (seconds) => ({ l: new Float32Array(Math.ceil(seconds * RATE)), r: new Float32Array(Math.ceil(seconds * RATE)) })

/** One cycle holding every harmonic below 15 kHz, each as loud as `level(frequency, number)` says */
export function harmonics(f0, level, random) {
  const table = new Float32Array(TABLE + 1)
  const count = Math.min(Math.floor(15000 / f0), TABLE / 3)
  for (let k = 1; k <= count; k++) {
    const a = level(k * f0, k)
    if (a < 1e-5) continue
    const phase = Math.floor(random() * TABLE)
    for (let i = 0; i < TABLE; i++) table[i] += a * SINE[(i * k + phase) & MASK]
  }
  table[TABLE] = table[0]
  return table
}

/** Resonances of a body, bell or throat: peaks of [frequency, width in octaves, dB] on a sloping floor */
export const body = (peaks) => (f) => {
  let gain = 0
  for (const [at, width, peak] of peaks) gain += peak * Math.exp(-((Math.log2(f / at) / width) ** 2))
  return db(gain)
}

const BLOCK = 32

/**
 * One player holding one note. `soft` and `loud` are single cycles of the same note played gently and hard;
 * `push(t)` (0..1) moves between them, because an instrument played louder is above all brighter.
 */
export function play(out, random, n) {
  const { start, seconds, f0, soft, loud, gain, pan = 0, attack, release, push, vibrato, scoop = 0, breath = 0, breathTone = 0.3 } = n
  const first = Math.floor(start * RATE)
  const total = Math.floor((seconds + release) * RATE)
  const angle = ((pan + 1) * Math.PI) / 4
  const [gl, gr] = [Math.cos(angle) * gain, Math.sin(angle) * gain]
  // The far ear hears it a moment later
  const late = Math.round(pan * 0.00035 * RATE)
  let phase = random() * TABLE
  let drift = 0
  let wobble = random() * 6.28
  let amp = 0
  let air = 0
  for (let i = 0; i < total; i += BLOCK) {
    const t = i / RATE
    const rise = t < attack ? smooth(t / attack) : 1
    const fall = t > seconds ? Math.max(0, 1 - (t - seconds) / release) ** 2 : 1
    const level = push(start + t)
    const goal = rise * fall * (0.12 + 0.88 * level)
    const mix = clamp(level * (0.75 + 0.25 * rise), 0, 1)
    drift += (random() - 0.5) * 1.1 - drift * 0.012
    wobble += ((vibrato.rate + drift * 0.06) * Math.PI * 2 * BLOCK) / RATE
    const deep = vibrato.depth * clamp((t - vibrato.delay) / 0.5, 0, 1)
    const bend = drift * 0.9 + Math.sin(wobble) * deep - scoop * Math.exp(-t / 0.035)
    const step = (f0 * cents(bend) * TABLE) / RATE
    const slope = (goal * (1 + Math.sin(wobble + 1) * deep * 0.006) - amp) / BLOCK
    for (let j = 0; j < BLOCK; j++) {
      const at = first + i + j
      amp += slope
      phase += step
      if (phase >= TABLE) phase -= TABLE
      const k = phase | 0
      const f = phase - k
      const a = soft[k] + (soft[k + 1] - soft[k]) * f
      const b = loud[k] + (loud[k + 1] - loud[k]) * f
      air += (random() * 2 - 1 - air) * breathTone
      const v = (a + (b - a) * mix + air * breath) * amp
      if (at >= 0 && at < out.l.length) out.l[at] += v * gl
      const far = at + late
      if (far >= 0 && far < out.r.length) out.r[far] += v * gr
    }
  }
}

/** Two-pole filter over a whole buffer (RBJ cookbook) */
export function filter(x, type, freq, q = 0.707, gainDb = 0) {
  const w = (2 * Math.PI * freq) / RATE
  const [c, s] = [Math.cos(w), Math.sin(w)]
  const alpha = s / (2 * q)
  const A = 10 ** (gainDb / 40)
  const sq = 2 * Math.sqrt(A) * alpha
  const [b0, b1, b2, a0, a1, a2] = {
    low: [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    high: [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + alpha, -2 * c, 1 - alpha],
    band: [alpha, 0, -alpha, 1 + alpha, -2 * c, 1 - alpha],
    peak: [1 + alpha * A, -2 * c, 1 - alpha * A, 1 + alpha / A, -2 * c, 1 - alpha / A],
    lowShelf: [A * (A + 1 - (A - 1) * c + sq), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - sq), A + 1 + (A - 1) * c + sq, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - sq],
    highShelf: [A * (A + 1 + (A - 1) * c + sq), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - sq), A + 1 - (A - 1) * c + sq, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - sq],
  }[type]
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y
    x[i] = y
  }
  return x
}

/** In-place radix-2 FFT */
function fft(re, im, inverse = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1
    const angle = ((inverse ? 2 : -2) * Math.PI) / size
    const cos = Float64Array.from({ length: half }, (_, k) => Math.cos(angle * k))
    const sin = Float64Array.from({ length: half }, (_, k) => Math.sin(angle * k))
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const [a, b] = [i + k, i + k + half]
        const tr = re[b] * cos[k] - im[b] * sin[k]
        const ti = re[b] * sin[k] + im[b] * cos[k]
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
}

/** Plays `x` in a room whose echo is `echo` */
export function convolve(x, echo) {
  let n = 1
  while (n < x.length + echo.length) n <<= 1
  const [ar, ai, br, bi] = Array.from({ length: 4 }, () => new Float64Array(n))
  ar.set(x)
  br.set(echo)
  fft(ar, ai)
  fft(br, bi)
  for (let i = 0; i < n; i++) {
    const r = ar[i] * br[i] - ai[i] * bi[i]
    ai[i] = ar[i] * bi[i] + ai[i] * br[i]
    ar[i] = r
  }
  fft(ar, ai, true)
  return Float32Array.from({ length: x.length }, (_, i) => ar[i] / n)
}

/** Echo of a wooden concert hall: a few early reflections, then a tail whose treble dies first */
export function hall(random) {
  const length = Math.floor(3.4 * RATE)
  const echo = new Float32Array(length)
  // [lowest, highest frequency, seconds to fall 60 dB, level]
  for (const [lo, hi, rt, level] of [[40, 250, 2.9, 1.1], [250, 1000, 2.6, 1], [1000, 3500, 2.0, 0.72], [3500, 9000, 1.1, 0.4]]) {
    const band = Float32Array.from({ length }, () => random() * 2 - 1)
    filter(filter(band, 'high', lo), 'low', hi)
    for (let i = 0; i < length; i++) {
      const t = i / RATE - 0.024
      if (t > 0) echo[i] += band[i] * level * Math.min(1, t / 0.045) * 10 ** ((-3 * t) / rt)
    }
  }
  for (let i = 0; i < 12; i++) echo[Math.floor((0.011 + random() * 0.07) * RATE)] += (random() < 0.5 ? -1 : 1) * (6 - i * 0.35)
  let energy = 0
  for (const v of echo) energy += v * v
  return echo.map((v) => v / Math.sqrt(energy))
}
