import { RATE, filter } from './dsp.mjs'

/** Adds a mono sound at `start`, with a little width so nothing sits in one ear */
export function place(out, sound, start, pan = 0) {
  const first = Math.floor(start * RATE)
  const angle = ((pan + 1) * Math.PI) / 4
  for (let i = 0; i < sound.length && first + i < out.l.length; i++) {
    if (first + i < 0) continue
    out.l[first + i] += sound[i] * Math.cos(angle)
    out.r[first + i] += sound[i] * Math.sin(angle)
  }
}

const buffer = (seconds) => new Float32Array(Math.floor(seconds * RATE))

/** A struck thing as a sum of dying tones: [frequency, level, seconds to fall 60 dB] */
function modes(sound, list, random, glide = 0) {
  for (const [f, level, ring] of list) {
    let phase = random() * 6.28
    const fade = 10 ** (-3 / (ring * RATE))
    let a = level
    for (let i = 0; i < sound.length; i++) {
      phase += ((f * (1 + glide * Math.exp(-i / RATE / 0.03))) * 6.28318) / RATE
      sound[i] += Math.sin(phase) * a * Math.min(1, i / 60)
      a *= fade
    }
  }
  return sound
}

function thump(sound, random, level, freq, seconds) {
  const noise = filter(Float32Array.from({ length: Math.floor(seconds * 4 * RATE) }, (_, i) => (random() * 2 - 1) * Math.exp(-i / RATE / seconds)), 'low', freq)
  noise.forEach((v, i) => {
    if (i < sound.length) sound[i] += v * level
  })
  return sound
}

export function timpani(out, random, f, start, gain = 1) {
  const bend = 1 + (random() - 0.5) * 0.002
  const list = [[1, 1, 1.9], [1.5, 0.55, 1.5], [1.98, 0.34, 1.1], [2.44, 0.2, 0.8], [2.9, 0.1, 0.6], [0.58, 0.28, 0.35]].map(([k, a, r]) => [f * k * bend, a * gain * 0.5, r])
  place(out, thump(modes(buffer(2.2), list, random, 0.012), random, gain * 0.9, 900, 0.018), start, 0.12)
}

/** Several players on big drums, never quite together */
export function drums(out, random, start, gain = 1, pitch = 1) {
  for (let i = 0; i < 4; i++) {
    const f = (58 + i * 7) * pitch
    const list = [[f, 1, 0.75], [f * 1.59, 0.5, 0.42], [f * 2.14, 0.3, 0.3], [f * 2.65, 0.16, 0.2]].map(([k, a, r]) => [k, a * gain * 0.3, r])
    place(out, thump(modes(buffer(1), list, random, 0.35), random, gain * 0.7, 2600, 0.009), start + random() * 0.014, -0.5 + i * 0.33)
  }
}

export function bassDrum(out, random, start, gain = 1) {
  place(out, thump(modes(buffer(2.6), [[38, 1, 2.2], [57, 0.6, 1.6], [83, 0.3, 1], [121, 0.14, 0.6]].map(([f, a, r]) => [f, a * gain * 0.8, r]), random, 0.25), random, gain * 0.5, 380, 0.04), start, 0)
}

/** Metal: noise coloured by hundreds of partials; `swell` seconds of mallet roll before the peak, then `ring` */
export function cymbal(out, random, peak, { swell = 0, ring = 3.2, gain = 1, pan = 0 } = {}) {
  const n = Math.floor((swell + ring) * RATE)
  const partials = Array.from({ length: 46 }, () => ({ f: 340 * 2 ** (random() * 5), phase: random() * 6.28, a: random() }))
  const sides = [0, 1].map(() => {
    const noise = Float32Array.from({ length: n }, () => random() * 2 - 1)
    return filter(filter(noise, 'high', 2600), 'peak', 5200, 0.6, 6)
  })
  const low = filter(Float32Array.from({ length: n }, () => random() * 2 - 1), 'band', 900, 0.8)
  const first = Math.floor((peak - swell) * RATE)
  for (let i = 0; i < n && first + i < out.l.length; i++) {
    const t = i / RATE - swell
    const level = t < 0 ? ((t + swell) / swell) ** 3 : Math.exp(-t * 1.15)
    // Treble arrives last in a roll and leaves first after a crash
    const air = t < 0 ? level : Math.exp(-t * 2.1) * (swell ? 1 : 1 + Math.exp(-t / 0.02))
    let shimmer = 0
    for (const p of partials) shimmer += Math.sin(p.phase + (p.f * 6.28318 * i) / RATE) * p.a
    const tone = shimmer * 0.012 * level + low[i] * 0.22 * level
    if (first + i < 0) continue
    out.l[first + i] += gain * (sides[0][i] * 0.2 * air + tone) * (1 - pan * 0.4)
    out.r[first + i] += gain * (sides[1][i] * 0.2 * air + tone) * (1 + pan * 0.4)
  }
}

/** Tam-tam: the blow is dark, then it opens */
export function gong(out, random, start, gain = 1) {
  const list = Array.from({ length: 60 }, () => {
    const f = 62 * 2 ** (random() * 5.2)
    return [f, (gain * 0.16 * random()) / (f / 120) ** 0.5, 5.5 / (f / 120) ** 0.35]
  })
  const sound = modes(buffer(6), list, random)
  for (let i = 0; i < sound.length; i++) sound[i] *= 0.45 + 0.55 * Math.min(1, i / RATE / 0.5)
  place(out, sound, start, 0.15)
}

export function bell(out, random, f, start, gain = 1) {
  place(out, modes(buffer(5), [[1, 0.5, 4.5], [2, 0.6, 3.6], [2.98, 0.42, 2.8], [4.16, 0.3, 2], [5.43, 0.2, 1.4], [0.5, 0.22, 4]].map(([k, a, r]) => [f * k, a * gain * 0.4, r]), random), start, -0.3)
}

export function glock(out, random, f, start, gain = 1) {
  place(out, modes(buffer(2), [[1, 1, 1.7], [2.76, 0.4, 0.7], [5.4, 0.2, 0.3]].map(([k, a, r]) => [f * k, a * gain * 0.2, r]), random), start, 0.3)
}

/** Celesta: a hammer on a steel plate, nearly a pure tone with a faint ring above */
export function celesta(out, random, f, start, gain = 1, pan = 0.3) {
  place(out, modes(buffer(3.2), [[1, 1, 2.4], [2.01, 0.16, 1.1], [4.03, 0.1, 0.5], [6.2, 0.04, 0.2]].map(([k, a, r]) => [f * k, a * gain * 0.22, r]), random), start, pan)
}
