import { RATE, body, cents, harmonics, hz, play } from './dsp.mjs'

/**
 * Sections of the orchestra. Each is a group of players who differ a little in tuning, timing, vibrato and
 * instrument: that spread, more than any single tone, is what an orchestra sounds like.
 */

const VIOLIN = [[290, 0.28, 5], [470, 0.3, 6], [1000, 0.5, 2], [2600, 0.55, 8], [5200, 0.6, -4]]
const VIOLA = [[220, 0.3, 5], [380, 0.35, 6], [900, 0.5, 2], [2000, 0.5, 6], [4500, 0.7, -6]]
const CELLO = [[110, 0.35, 5], [210, 0.35, 6], [600, 0.5, 3], [1600, 0.6, 5], [4000, 0.8, -8]]
const BASS = [[65, 0.4, 5], [110, 0.4, 6], [400, 0.6, 2], [1200, 0.7, 2], [3200, 0.8, -10]]

/** Harmonics falling off at `slope` per number, rolled away above `top` */
const spectrum = (slope, top, shape) => (f, k) => (k ** -slope * shape(f)) / (1 + (f / top) ** 4)

const BOWED = { soft: [1.35, 2600], loud: [1.0, 5800], attack: 0.13, release: 0.22, vibrato: [5.6, 15, 0.22], breath: 0.02, breathTone: 0.55, scoop: 0 }
const BLOWN = { attack: 0.06, release: 0.16, vibrato: [4.8, 4, 0.5], breath: 0.012, breathTone: 0.25, scoop: 35 }
const SUNG = { attack: 0.24, release: 0.4, vibrato: [5.4, 22, 0.25], breath: 0.014, breathTone: 0.3, scoop: 25 }

const SECTIONS = {
  violins1: { ...BOWED, players: 16, peaks: VIOLIN, seat: [-0.75, -0.2] },
  violins2: { ...BOWED, players: 14, peaks: VIOLIN, seat: [-0.45, 0.05] },
  violas: { ...BOWED, players: 10, peaks: VIOLA, seat: [0.0, 0.4] },
  cellos: { ...BOWED, players: 10, peaks: CELLO, seat: [0.25, 0.65], vibrato: [5.2, 13, 0.25] },
  basses: { ...BOWED, players: 7, peaks: BASS, seat: [0.5, 0.8], vibrato: [4.6, 6, 0.4], attack: 0.16 },
  soloCello: { ...BOWED, players: 1, peaks: CELLO, seat: [0.2, 0.2], vibrato: [5.3, 21, 0.18], breath: 0.03, solo: true },
  horns: { ...BLOWN, players: 6, soft: [2.3, 1100], loud: [0.95, 3000], peaks: [[340, 0.7, 7], [750, 0.5, 4], [2400, 0.6, -4]], seat: [-0.45, -0.05] },
  trumpets: { ...BLOWN, players: 3, soft: [1.7, 2200], loud: [0.45, 7000], peaks: [[1250, 0.7, 7], [2600, 0.5, 4]], seat: [0.1, 0.35], attack: 0.045 },
  trombones: { ...BLOWN, players: 4, soft: [1.9, 1300], loud: [0.6, 4600], peaks: [[520, 0.6, 6], [1500, 0.6, 4]], seat: [0.3, 0.6] },
  tuba: { ...BLOWN, players: 2, soft: [2.0, 700], loud: [1.1, 1900], peaks: [[230, 0.7, 6]], seat: [0.45, 0.55], attack: 0.08 },
  flute: { ...BLOWN, players: 1, soft: [2.9, 2600], loud: [2.1, 4200], peaks: [[900, 0.8, 4]], seat: [-0.1, -0.1], vibrato: [5.1, 13, 0.2], breath: 0.045, breathTone: 0.4, scoop: 12, attack: 0.07, solo: true },
  women: { ...SUNG, players: 14, soft: [1.7, 2600], loud: [1.1, 4600], peaks: [[820, 0.3, 13], [1200, 0.25, 10], [2900, 0.3, 11], [3900, 0.3, 4]], seat: [-0.6, 0.1] },
  men: { ...SUNG, players: 14, soft: [1.7, 2000], loud: [1.1, 4000], peaks: [[640, 0.32, 13], [1080, 0.25, 10], [2650, 0.3, 11], [3300, 0.3, 6]], seat: [-0.1, 0.6] },
}

export class Section {
  constructor(name, random, push) {
    const spec = SECTIONS[name]
    this.spec = spec
    this.random = random
    this.push = push
    this.cache = new Map()
    this.players = Array.from({ length: spec.players }, (_, i) => ({
      tune: spec.solo ? 0 : (random() + random() - 1) * 11,
      late: spec.solo ? 0 : random() * 0.035,
      pan: spec.seat[0] + ((spec.seat[1] - spec.seat[0]) * (i + 0.5)) / spec.players,
      // No two instruments resonate alike
      shape: body(spec.peaks.map(([f, w, g]) => [f * cents((random() - 0.5) * 160), w, g + (random() - 0.5) * 4])),
      rate: spec.vibrato[0] * (0.92 + random() * 0.16),
      depth: spec.vibrato[1] * (0.7 + random() * 0.6),
    }))
  }

  cycles(player, midi) {
    const id = `${this.players.indexOf(player)}:${midi}`
    if (!this.cache.has(id)) {
      const make = ([slope, top]) => {
        const table = harmonics(hz(midi), spectrum(slope, top, player.shape), this.random)
        let power = 0
        for (const v of table) power += v * v
        const gain = 0.25 / Math.sqrt(power / table.length)
        return table.map((v) => v * gain)
      }
      this.cache.set(id, { soft: make(this.spec.soft), loud: make(this.spec.loud) })
    }
    return this.cache.get(id)
  }

  /** `part` of the players hold `midi`; a short note is bowed or tongued off the string */
  note(out, midi, start, seconds, { gain = 1, short = false, share = [0, 1], accent = 0 } = {}) {
    const { spec, random } = this
    const from = Math.floor(share[0] * this.players.length)
    const to = Math.max(from + 1, Math.round(share[1] * this.players.length))
    const group = this.players.slice(from, to)
    group.forEach((p) => {
      const jitter = short ? (random() - 0.5) * 0.014 : p.late + random() * 0.02
      play(out, random, {
        start: start + jitter,
        seconds: short ? seconds * (0.85 + random() * 0.3) : seconds,
        f0: hz(midi) * cents(p.tune),
        ...this.cycles(p, midi),
        gain: (gain * (0.85 + random() * 0.3)) / Math.sqrt(group.length),
        pan: p.pan,
        attack: short ? 0.012 + random() * 0.008 : spec.attack * (0.8 + random() * 0.5),
        release: short ? 0.09 : spec.release,
        push: accent ? (t) => Math.min(1, this.push(t) + accent * Math.exp(-(t - start) / 0.12)) : this.push,
        vibrato: { rate: p.rate, depth: short ? 0 : p.depth, delay: spec.vibrato[2] * (0.7 + random() * 0.6) },
        scoop: spec.scoop * random(),
        breath: spec.breath * (short ? 3 : 1),
        breathTone: spec.breathTone,
      })
    })
  }
}

/** A plucked string: a burst of noise going round a loop that dulls it a little each time (Karplus and Strong) */
export function pluck(out, random, midi, start, { gain = 1, pan = 0, ring = 3, bright = 0.5 } = {}) {
  const f0 = hz(midi)
  const exact = RATE / f0 - 0.5
  const size = Math.floor(exact)
  const tune = exact - size
  const loop = new Float32Array(size)
  let last = 0
  for (let i = 0; i < size; i++) {
    last += (random() * 2 - 1 - last) * bright
    loop[i] = last
  }
  // Plucking near the middle leaves out the even harmonics' edge
  const shaped = loop.map((v, i) => v - 0.6 * loop[(i + Math.floor(size * 0.4)) % size])
  const keep = 10 ** (-3 / (f0 * ring))
  const first = Math.floor(start * RATE)
  const angle = ((pan + 1) * Math.PI) / 4
  let [previous, held] = [0, 0]
  for (let i = 0; i < ring * 1.2 * RATE && first + i < out.l.length; i++) {
    const k = i % size
    const v = shaped[k]
    const mean = (v + previous) * 0.5
    previous = v
    held = mean * (1 - tune) + held * tune
    shaped[k] = mean * keep
    const s = v * gain * Math.min(1, i / 40)
    out.l[first + i] += s * Math.cos(angle)
    out.r[first + i] += s * Math.sin(angle)
  }
}
