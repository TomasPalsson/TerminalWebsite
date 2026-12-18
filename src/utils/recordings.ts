import { versioned } from './assetVersions'
import { liveContext } from './audio'
import { RECORDING_TABLE } from './recordingTable'

/**
 * Real recordings for the world outside (see public/audio/world/CREDITS.md), fetched once each and kept decoded.
 * Until one has arrived, and for good if it never does, the play functions answer false and the caller makes the
 * sound itself the way it always did. Not all are fetched on arrival: what plays at once is (world/worldAudio.ts),
 * the rest when the walker comes near where it is heard (world/earshot.ts), and anything else the first time
 * somebody tries to play it.
 */
export type RecordingKey = keyof typeof RECORDING_TABLE

type Entry = { file: string; seconds: number; takes?: readonly (readonly [number, number])[]; loop?: readonly [number, number] }
const TABLE: Record<RecordingKey, Entry> = RECORDING_TABLE

export const RECORDING_KEYS = Object.keys(RECORDING_TABLE) as RecordingKey[]
/** Where the file lies on the site */
export const pathOf = (key: RecordingKey) => `/audio/world/${TABLE[key].file}`
/** The address it is asked for by: the path with the version of its bytes, so a recording baked anew is fetched anew */
export const urlOf = (key: RecordingKey) => versioned(pathOf(key))
/** Where each take lies in its file: [start, seconds] */
export const takesOf = (key: RecordingKey) => TABLE[key].takes ?? []
/** The stretch that repeats without a seam: [start, seconds], or nothing for a file of takes */
export const loopOf = (key: RecordingKey) => TABLE[key].loop ?? null

/** Any take but the one played last, so a sound never comes twice in a row; `random` is 0..1 */
export function pickTake(count: number, last: number, random = Math.random()): number {
  if (count <= 1) return 0
  const fresh = last >= 0 && last < count ? count - 1 : count
  const pick = Math.min(fresh - 1, Math.floor(random * fresh))
  return fresh < count && pick >= last ? pick + 1 : pick
}

/** A playing speed a little off true, so no two plays are the same pitch; `random` is 0..1 */
export const rateFor = (spread: number, random = Math.random()) => 1 + (random * 2 - 1) * spread

type Slot = { ctx: BaseAudioContext; buffer: AudioBuffer | null; arriving: Promise<AudioBuffer | null> }
const shelf = new Map<RecordingKey, Slot>()
const lastTake = new Map<RecordingKey, number>()

async function fetched(ctx: BaseAudioContext, key: RecordingKey): Promise<AudioBuffer | null> {
  try {
    const answer = await fetch(urlOf(key))
    if (!answer.ok) return null
    const data = await answer.arrayBuffer()
    // The older form with callbacks is the one every browser has
    return await new Promise<AudioBuffer>((done, fail) => void ctx.decodeAudioData(data, done, fail))
  } catch {
    return null
  }
}

function slotOf(ctx: BaseAudioContext, key: RecordingKey): Slot {
  const have = shelf.get(key)
  if (have?.ctx === ctx) return have
  const slot: Slot = { ctx, buffer: null, arriving: Promise.resolve(null) }
  slot.arriving = fetched(ctx, key).then((buffer) => (slot.buffer = buffer))
  shelf.set(key, slot)
  return slot
}

/** Asks for a recording (once) and says when it is here; null when it could not be had */
export function loadRecording(key: RecordingKey): Promise<AudioBuffer | null> {
  const ctx = liveContext()
  return ctx ? slotOf(ctx, key).arriving : Promise.resolve(null)
}

/** Fetches every recording, one after another so they do not crowd out what the page needs first */
export function preloadRecordings(keys: readonly RecordingKey[] = RECORDING_KEYS): Promise<void> {
  return keys.reduce((before, key) => before.then(() => loadRecording(key)).then(() => undefined), Promise.resolve())
}

const inLine = new Set<RecordingKey>()
let line: Promise<unknown> = Promise.resolve()

/**
 * Asks for a recording without hurry: it is fetched after whatever was wanted before it, one at a time. Costs next
 * to nothing when it is here or in the line already, so it may be asked for again and again.
 */
export function wantRecording(key: RecordingKey): void {
  const ctx = liveContext()
  if (!ctx || inLine.has(key) || shelf.get(key)?.ctx === ctx) return
  inLine.add(key)
  line = line.then(() => loadRecording(key)).then(() => void inLine.delete(key))
}

/** The decoded recording if it is here; asks for it otherwise, so a later call may find it */
function ready(key: RecordingKey): { ctx: AudioContext; buffer: AudioBuffer } | null {
  const ctx = liveContext()
  const buffer = ctx ? slotOf(ctx, key).buffer : null
  return ctx && buffer ? { ctx, buffer } : null
}

export const hasRecording = (key: RecordingKey) => ready(key) !== null

export type PlayOptions = {
  /** Loudness, 1 = as baked (takes peak at 0.7) */
  gain?: number
  /** Playing speed, and with it pitch */
  rate?: number
  /** How far the speed may stray either way at random: 0.06 by default */
  spread?: number
  /** -1 left to 1 right */
  pan?: number
  /** Seconds from now */
  delay?: number
  /** Where to send it instead of the speakers */
  out?: AudioNode
  /** This take rather than a random one */
  take?: number
}

/** Level and, if asked, side: returns the node to feed */
function chain(ctx: AudioContext, gain: number, pan: number | undefined, out: AudioNode | undefined): GainNode {
  const level = ctx.createGain()
  level.gain.value = gain
  if (pan !== undefined && typeof ctx.createStereoPanner === 'function') {
    const side = ctx.createStereoPanner()
    side.pan.value = pan
    level.connect(side)
    side.connect(out ?? ctx.destination)
  } else level.connect(out ?? ctx.destination)
  return level
}

/** Plays one take of a recording; false when it is not here (yet), and then the caller makes the sound itself */
export function playRecording(key: RecordingKey, { gain = 1, rate = 1, spread = 0.06, pan, delay = 0, out, take }: PlayOptions = {}): boolean {
  try {
    const takes = takesOf(key)
    const have = takes.length ? ready(key) : null
    if (!have) return false
    const index = take === undefined ? pickTake(takes.length, lastTake.get(key) ?? -1) : Math.abs(Math.floor(take)) % takes.length
    lastTake.set(key, index)
    const [from, seconds] = takes[index]
    const source = have.ctx.createBufferSource()
    source.buffer = have.buffer
    source.playbackRate.value = rate * rateFor(spread)
    source.connect(chain(have.ctx, gain, pan, out))
    source.start(have.ctx.currentTime + delay, from, seconds)
    return true
  } catch {
    return false
  }
}

/** Plays a stretch from anywhere in a looping recording, eased in and out: a moment of something that never stops */
export function playGrain(key: RecordingKey, seconds: number, { gain = 1, rate = 1, spread = 0.06, pan, delay = 0, out }: PlayOptions = {}): boolean {
  try {
    const loop = loopOf(key)
    const have = loop ? ready(key) : null
    if (!have || !loop) return false
    const { ctx } = have
    const at = ctx.currentTime + delay
    const ease = Math.min(0.25, seconds / 3)
    const level = chain(ctx, gain, pan, out)
    level.gain.setValueAtTime(0.0001, at)
    level.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), at + ease)
    level.gain.setValueAtTime(Math.max(0.0001, gain), at + seconds - ease)
    level.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
    const source = ctx.createBufferSource()
    source.buffer = have.buffer
    source.playbackRate.value = rate * rateFor(spread)
    source.connect(level)
    source.start(at, loop[0] + Math.random() * Math.max(0, loop[1] - seconds * 1.2), seconds * 1.2)
    return true
  } catch {
    return false
  }
}

export type Bed = { level: GainNode; stop: () => void }

/** Starts a looping recording, silent, into `out`: the caller moves `level` and stops it. Null when it is not here */
export function startBed(key: RecordingKey, out?: AudioNode, pan?: number): Bed | null {
  try {
    const loop = loopOf(key)
    const have = loop ? ready(key) : null
    if (!have || !loop) return null
    const source = have.ctx.createBufferSource()
    source.buffer = have.buffer
    source.loop = true
    source.loopStart = loop[0]
    source.loopEnd = loop[0] + loop[1]
    const level = chain(have.ctx, 0, pan, out)
    source.connect(level)
    source.start(0, loop[0] + Math.random() * loop[1])
    return { level, stop: () => source.stop() }
  } catch {
    return null
  }
}

type Fed = { bed: Bed; ctx: AudioContext; side: StereoPannerNode | null; quiet: ReturnType<typeof setTimeout> | null }
const fed = new Map<RecordingKey, Fed>()

/** A bed for `feedBed`, with a panner of its own so the sound can move from side to side */
function fedBed(key: RecordingKey): Fed | null {
  const ctx = liveContext()
  const have = fed.get(key)
  if (!ctx || have?.ctx === ctx) return have ?? null
  const side = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null
  side?.connect(ctx.destination)
  const bed = startBed(key, side ?? undefined)
  if (!bed) return null
  const made: Fed = { bed, ctx, side, quiet: null }
  fed.set(key, made)
  return made
}

/**
 * For a sound heard only while something keeps saying so (a fire while you are near it): each call sets how loud the
 * looping recording is and from which side, and it fades away by itself `hold` seconds after the last call.
 * False when the recording is not here.
 */
export function feedBed(key: RecordingKey, level: number, pan = 0, hold = 3): boolean {
  try {
    const f = fedBed(key)
    if (!f) return false
    const now = f.ctx.currentTime
    f.bed.level.gain.setTargetAtTime(level, now, 0.35)
    f.side?.pan.setTargetAtTime(pan, now, 0.2)
    if (f.quiet) clearTimeout(f.quiet)
    f.quiet = setTimeout(() => {
      fed.delete(key)
      f.bed.level.gain.setTargetAtTime(0, f.ctx.currentTime, 0.4)
      setTimeout(() => {
        f.bed.stop()
        f.side?.disconnect()
      }, 2500)
    }, hold * 1000)
    return true
  } catch {
    return false
  }
}

export function resetRecordingsForTests(): void {
  fed.forEach((f) => f.quiet && clearTimeout(f.quiet))
  fed.clear()
  shelf.clear()
  lastTake.clear()
  inLine.clear()
  line = Promise.resolve()
}
