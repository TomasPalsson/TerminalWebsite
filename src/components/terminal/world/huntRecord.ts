/**
 * What the light hunt keeps between visits besides which lights are home (those are in the scene store): seconds
 * spent hunting outdoors and snowballs thrown, for the light-hearted score at the end, the best time of every
 * hunt finished, which starting over keeps, and which hunt this is with the seed its lights were hidden by.
 */

const KEY = 'terminal3d-hunt'

/**
 * `best`: the fewest seconds any hunt took to bring all twelve home (null: none finished yet), whatever the lights'
 * hiding places were. `hunt`: 1 for the first, one more for every start over. `seed`: where this hunt's lights hide
 * (null: the first hunt's places, which teach how it goes; see `layoutOf`)
 */
export type HuntRecord = { seconds: number; throws: number; best: number | null; hunt: number; seed: number | null }

const fresh = (): HuntRecord => ({ seconds: 0, throws: 0, best: null, hunt: 1, seed: null })
const record: HuntRecord = fresh()

/** Seeds are whole numbers from 1 to this: one base-3 digit for each of the twelve lights' choice between its three later places */
export const SEEDS = 3 ** 12 - 1

/** A seed for the next hunt, never the one before it */
export function newSeed(before: number | null, random = Math.random): number {
  const seed = 1 + Math.floor(random() * SEEDS)
  return seed === before ? (seed % SEEDS) + 1 : seed
}

const whole = (v: unknown, least: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= least
/** The best time as it stood before the hunt just finished, for the closing card to weigh this one against */
let bestBefore: number | null = null
let loaded = false
/** Seconds of hunting not yet written down: the clock ticks often, the storage is written now and then */
let unsaved = 0

function load() {
  if (loaded || typeof window === 'undefined') return
  loaded = true
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<HuntRecord>
    if (typeof raw.seconds === 'number' && raw.seconds >= 0) record.seconds = raw.seconds
    if (typeof raw.throws === 'number' && raw.throws >= 0) record.throws = raw.throws
    if (typeof raw.best === 'number' && raw.best > 0) record.best = raw.best
    if (whole(raw.hunt, 1)) record.hunt = raw.hunt
    // A later hunt always has a seed: one lost to a spoilt record is made again, and kept
    if (record.hunt > 1 && whole(raw.seed, 1) && raw.seed <= SEEDS) record.seed = raw.seed
    else if (record.hunt > 1) {
      record.seed = newSeed(null)
      save()
    }
  } catch {
    // Storage unavailable or spoilt: start from nothing
  }
}

function save() {
  unsaved = 0
  try {
    localStorage.setItem(KEY, JSON.stringify(record))
  } catch {
    // Private mode: the score lives as long as the page
  }
}

/** The record as it stands */
export function huntRecord(): Readonly<HuntRecord> {
  load()
  return record
}

/** Time spent outdoors while lights are still out there */
export function addHuntTime(seconds: number) {
  load()
  record.seconds += seconds
  unsaved += seconds
  if (unsaved >= 5) save()
}

/** One more snowball */
export function noteThrow() {
  load()
  record.throws += 1
  save()
}

/** Writes down whatever time is still unsaved: when the hunt ends or the visitor goes in */
export function flushHunt() {
  if (unsaved > 0) save()
}

/** Every light is home: this hunt's time becomes the best if it is one */
export function finishHunt() {
  load()
  bestBefore = record.best
  if (record.seconds > 0 && (record.best === null || record.seconds < record.best)) record.best = record.seconds
  save()
}

/** The best time before the hunt that just finished (null: it was the first) */
export const previousBest = () => bestBefore

/** The next hunt, its lights hidden afresh; the best time stays */
export function resetHuntRecord() {
  load()
  record.seconds = 0
  record.throws = 0
  record.hunt += 1
  record.seed = newSeed(record.seed)
  save()
}

/** Test hook: forgets what was loaded */
export function forgetHuntRecord() {
  loaded = false
  unsaved = 0
  bestBefore = null
  Object.assign(record, fresh())
}
