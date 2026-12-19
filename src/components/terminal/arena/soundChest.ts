import { chimeFreq, noise, osc, type Chain } from './soundCore'

/** Cues of the chest ceremony. `n` is the prize number (fanfares climb with it) or the reel's tick number. */
export type ChestCue = 'rattle' | 'burst' | 'coins' | 'tick' | 'fanfare-common' | 'fanfare-rare' | 'fanfare-epic' | 'fanfare-legendary' | 'collect' | 'buy' | 'deny' | 'refund' | 'dealer-in' | 'dealer-out'

function rattle(c: Chain, t: number) {
  // Locks and hinges knocking, faster and louder for 1.2 s
  for (let at = 0, gap = 0.14; at < 1.2; at += gap, gap = Math.max(0.035, gap * 0.88)) {
    const v = 0.1 + at * 0.12
    noise(c, { at: t + at, dur: 0.05, peak: v, filter: 'bandpass', from: 2200 + Math.random() * 1500, q: 3 })
    osc(c, { type: 'square', from: 120 + Math.random() * 60, to: 70, at: t + at, dur: 0.06, peak: v * 0.7 })
  }
}

function burst(c: Chain, t: number) {
  osc(c, { type: 'sine', from: 160, to: 38, at: t, dur: 0.7, peak: 0.6 })
  noise(c, { at: t, dur: 0.9, peak: 0.4, filter: 'lowpass', from: 6000, to: 200 })
  osc(c, { type: 'sawtooth', from: 220, to: 1760, at: t, dur: 0.5, peak: 0.12, attack: 0.05 })
  ;[523, 784, 1047].forEach((f) => osc(c, { type: 'triangle', from: f, at: t + 0.05, dur: 1, peak: 0.1, attack: 0.02 }))
}

/** A shower of coin tinkles: two quick high partials each, spread over 1.6 s */
function coins(c: Chain, t: number) {
  for (let i = 0; i < 34; i++) {
    const at = t + Math.random() * 1.6
    const f = 1900 + Math.random() * 1600
    osc(c, { type: 'sine', from: f, at, dur: 0.12, peak: 0.07 })
    osc(c, { type: 'sine', from: f * 1.5, at: at + 0.03, dur: 0.1, peak: 0.05 })
  }
}

/** Reel tick: a dry click whose pitch climbs a little with the tick number so the slowdown feels like a wind-down */
function tick(c: Chain, t: number, n: number) {
  osc(c, { type: 'square', from: 1500 + n * 40, to: 900, at: t, dur: 0.035, peak: 0.09 })
  noise(c, { at: t, dur: 0.02, peak: 0.06, filter: 'highpass', from: 4000 })
}

/** Store purchase: a till bell, a coin spill and a rising two-note "ka-ching" */
function buy(c: Chain, t: number) {
  ;[1568, 2093].forEach((f, i) => osc(c, { type: 'square', from: f, at: t + i * 0.07, dur: 0.18, peak: 0.07 }))
  ;[1568, 2093, 3136].forEach((f, i) => osc(c, { type: 'sine', from: f, at: t + i * 0.07, dur: 0.5, peak: 0.1 }))
  for (let i = 0; i < 9; i++) osc(c, { type: 'sine', from: 2200 + Math.random() * 1800, at: t + 0.12 + Math.random() * 0.4, dur: 0.1, peak: 0.05 })
}

/** Cannot afford or locked: a short low buzz */
function deny(c: Chain, t: number) {
  osc(c, { type: 'sawtooth', from: 150, to: 90, at: t, dur: 0.16, peak: 0.1 })
  osc(c, { type: 'square', from: 110, to: 70, at: t + 0.09, dur: 0.16, peak: 0.08 })
}

/** Refund: coins pouring back, a falling run of notes */
function refund(c: Chain, t: number) {
  ;[1568, 1319, 1047, 784].forEach((f, i) => osc(c, { type: 'triangle', from: f, at: t + i * 0.08, dur: 0.3, peak: 0.1 }))
  coins(c, t)
}

/** The dealer jacks in: a static crackle, a rising glitch run, a low thump as the stall lands */
function dealerIn(c: Chain, t: number) {
  noise(c, { at: t, dur: 0.5, peak: 0.16, filter: 'bandpass', from: 1500, to: 6000, q: 4 })
  ;[330, 392, 494, 659, 784, 988].forEach((f, i) => osc(c, { type: 'square', from: f, at: t + 0.05 + i * 0.06, dur: 0.07, peak: 0.07 }))
  osc(c, { type: 'sine', from: 140, to: 50, at: t + 0.4, dur: 0.4, peak: 0.3 })
}

/** The dealer jacks out: a falling stutter and a fading hiss */
function dealerOut(c: Chain, t: number) {
  ;[988, 784, 587, 440, 330, 220].forEach((f, i) => osc(c, { type: 'square', from: f, at: t + i * 0.07, dur: 0.06, peak: 0.07 }))
  noise(c, { at: t + 0.1, dur: 0.6, peak: 0.12, filter: 'lowpass', from: 5000, to: 200 })
}

const RATIOS = { common: [1, 1.25, 1.5], rare: [1, 1.25, 1.5, 2], epic: [1, 1.25, 1.5, 2, 2.5], legendary: [1, 1.25, 1.5, 2, 2.5, 3, 4] }

/** Each prize's fanfare is a rising arpeggio on a root that climbs a pentatonic step per prize; rarer = longer, shinier */
function fanfare(c: Chain, t: number, rarity: keyof typeof RATIOS, n: number) {
  const root = chimeFreq(2 + n * 2)
  const gap = rarity === 'legendary' ? 0.07 : 0.06
  RATIOS[rarity].forEach((r, i) => {
    osc(c, { type: 'square', from: root * r, at: t + i * gap, dur: 0.3, peak: 0.07 })
    osc(c, { type: 'sine', from: root * r * 2, at: t + i * gap, dur: 0.55, peak: 0.1 })
  })
  if (rarity === 'epic' || rarity === 'legendary') noise(c, { at: t, dur: 0.6, peak: 0.12, filter: 'highpass', from: 2000, to: 9000 })
  if (rarity === 'legendary') {
    ;[1, 1.25, 1.5, 2].forEach((r) => osc(c, { type: 'sawtooth', from: root * r * 0.5, at: t + 0.1, dur: 1.4, peak: 0.07, attack: 0.08 }))
    osc(c, { type: 'sine', from: root * 4, to: root * 6, at: t + 0.3, dur: 0.9, peak: 0.07, attack: 0.1 })
  }
}

export function playChest(c: Chain, cue: ChestCue, n = 0): void {
  const t = c.ctx.currentTime + 0.01
  if (cue === 'rattle') rattle(c, t)
  else if (cue === 'burst') burst(c, t)
  else if (cue === 'coins') coins(c, t)
  else if (cue === 'tick') tick(c, t, n)
  else if (cue === 'buy') buy(c, t)
  else if (cue === 'deny') deny(c, t)
  else if (cue === 'refund') refund(c, t)
  else if (cue === 'dealer-in') dealerIn(c, t)
  else if (cue === 'dealer-out') dealerOut(c, t)
  else if (cue === 'collect') [523, 784, 1047].forEach((f, i) => osc(c, { type: 'triangle', from: f, at: t + i * 0.05, dur: 0.25, peak: 0.12 }))
  else fanfare(c, t, cue.slice(8) as keyof typeof RATIOS, n)
}
