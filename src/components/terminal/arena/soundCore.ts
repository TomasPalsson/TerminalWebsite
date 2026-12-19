/** Shared plumbing for the arena's synthesized audio: pure helpers, the master chain, and two voice builders. */

const PENT = [0, 2, 4, 7, 9]
const BASE_HZ = 261.63
/** Three octaves of C major pentatonic, then the chime holds on the top note */
export const CHIME_TOP = 15

/** Frequency of the pickup chime for a streak: climbs one pentatonic step per gem, holds at the top */
export function chimeFreq(streak: number): number {
  const i = Math.max(0, Math.min(CHIME_TOP, Math.floor(streak)))
  const semis = 12 * Math.floor(i / 5) + PENT[i % 5]
  return BASE_HZ * 2 ** (semis / 12)
}

/** Allows at most `perSecond` calls per second; time is passed in so tests need no clock */
export function makeLimiter(perSecond: number): (now: number) => boolean {
  let last = -Infinity
  return (now) => {
    if (now - last < 1 / perSecond) return false
    last = now
    return true
  }
}

/** Seconds per 16th note */
export const stepSeconds = (bpm: number) => 60 / bpm / 4

/** How many scheduler steps start before `now + ahead`, given the time of the next unscheduled one */
export function stepsDue(nextAt: number, now: number, ahead: number, stepDur: number): number {
  const span = now + ahead - nextAt
  return span <= 0 ? 0 : Math.ceil(span / stepDur)
}

export type Chain = { ctx: AudioContext; master: GainNode; sfx: GainNode; music: GainNode; noise: AudioBuffer }

const MASTER = 0.5
const MAX_VOICES = 48
const live = new Set<AudioScheduledSourceNode>()
let chain: Chain | null = null

export const getChain = () => chain

/** Builds master -> compressor -> destination, with separate sfx and music buses (music sits low so sfx cut through) */
export function buildChain(ctx: AudioContext): Chain {
  const master = ctx.createGain()
  master.gain.value = MASTER
  const comp = ctx.createDynamicsCompressor()
  master.connect(comp)
  comp.connect(ctx.destination)
  const sfx = ctx.createGain()
  sfx.connect(master)
  const music = ctx.createGain()
  // The music swells in over two seconds rather than starting mid-beat as you arrive
  music.gain.setValueAtTime(0, ctx.currentTime)
  music.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 2)
  music.connect(master)
  const len = ctx.sampleRate
  const noise = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  chain = { ctx, master, sfx, music, noise }
  return chain
}

/** Fades the master out over 0.3 s, stops every live source, then drops the chain */
export function teardownChain(): void {
  const c = chain
  if (!c) return
  chain = null
  const t = c.ctx.currentTime
  c.master.gain.cancelScheduledValues(t)
  c.master.gain.setValueAtTime(c.master.gain.value, t)
  c.master.gain.linearRampToValueAtTime(0, t + 0.3)
  setTimeout(() => {
    live.forEach((s) => { try { s.stop() } catch { /* already stopped */ } })
    live.clear()
    c.master.disconnect()
  }, 350)
}

function register(src: AudioScheduledSourceNode, end: number, ctx: AudioContext) {
  live.add(src)
  src.onended = () => live.delete(src)
  src.stop(Math.max(end, ctx.currentTime) + 0.05)
}

export type ToneOpts = {
  type: OscillatorType
  from: number
  to?: number
  at: number
  dur: number
  peak: number
  /** Seconds to reach the peak */
  attack?: number
  detune?: number
  dest?: AudioNode
}

/** One oscillator through an exponential envelope; silently skipped when too many voices are alive */
export function osc(c: Chain, o: ToneOpts): void {
  if (live.size >= MAX_VOICES) return
  const src = c.ctx.createOscillator()
  const g = c.ctx.createGain()
  src.type = o.type
  src.frequency.setValueAtTime(o.from, o.at)
  if (o.to) src.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur)
  if (o.detune) src.detune.value = o.detune
  const atk = o.attack ?? 0.004
  g.gain.setValueAtTime(0.0001, o.at)
  g.gain.exponentialRampToValueAtTime(o.peak, o.at + atk)
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur)
  src.connect(g)
  g.connect(o.dest ?? c.sfx)
  src.start(o.at)
  register(src, o.at + o.dur, c.ctx)
}

export type NoiseOpts = { at: number; dur: number; peak: number; filter: BiquadFilterType; from: number; to?: number; q?: number; dest?: AudioNode }

/** A burst of filtered noise with a fast decay; the filter may sweep from `from` to `to` */
export function noise(c: Chain, o: NoiseOpts): void {
  if (live.size >= MAX_VOICES) return
  const src = c.ctx.createBufferSource()
  src.buffer = c.noise
  const f = c.ctx.createBiquadFilter()
  f.type = o.filter
  f.Q.value = o.q ?? 1
  f.frequency.setValueAtTime(o.from, o.at)
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur)
  const g = c.ctx.createGain()
  g.gain.setValueAtTime(o.peak, o.at)
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.dur)
  src.connect(f)
  f.connect(g)
  g.connect(o.dest ?? c.sfx)
  src.start(o.at, Math.random() * 0.5, o.dur + 0.02)
  register(src, o.at + o.dur, c.ctx)
}
