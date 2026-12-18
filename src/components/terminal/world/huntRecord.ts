/**
 * What the light hunt keeps between visits besides which lights are home (those are in the scene store): seconds
 * spent hunting outdoors and snowballs thrown, for the light-hearted score at the end.
 */

const KEY = 'terminal3d-hunt'

export type HuntRecord = { seconds: number; throws: number }

const record: HuntRecord = { seconds: 0, throws: 0 }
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

/** A fresh hunt */
export function resetHuntRecord() {
  load()
  record.seconds = 0
  record.throws = 0
  save()
}

/** Test hook: forgets what was loaded */
export function forgetHuntRecord() {
  loaded = false
  unsaved = 0
  record.seconds = 0
  record.throws = 0
}
