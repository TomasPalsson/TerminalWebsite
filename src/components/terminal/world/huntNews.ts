import { useSyncExternalStore } from 'react'

/**
 * What the hunt has to tell the visitor, written by the world and read by the HUD: one short line in the terminal's
 * voice at a time, a quieter footnote under it when a note is ticked, and whether the closing card is up.
 */
export type HuntNews = {
  /** The line on show, or null */
  line: string | null
  /** Bumps for every line, so the same words said twice still show again */
  nonce: number
  /** A ticked note, said under the line (or the hint) so it never covers either; one at a time, in turn */
  note: string | null
  /** The closing card is up */
  ending: boolean
  /** Bumps with every ping of hot and cold, so the edge of the screen can breathe with it */
  beat: number
}

let news: HuntNews = { line: null, nonce: 0, note: null, ending: false, beat: 0 }
const listeners = new Set<() => void>()
let timers: ReturnType<typeof setTimeout>[] = []

function set(partial: Partial<HuntNews>) {
  news = { ...news, ...partial }
  listeners.forEach((listener) => listener())
}

/** Says each line in turn for `seconds` apiece, replacing whatever was being said */
export function say(lines: string[], seconds = 6) {
  timers.forEach(clearTimeout)
  timers = lines.map((line, i) => setTimeout(() => set({ line, nonce: news.nonce + 1 }), i * seconds * 1000))
  timers.push(setTimeout(() => set({ line: null }), lines.length * seconds * 1000))
}

/** Seconds a note stays: long enough to read at a glance and a half, longer for a long one, never past ten */
export const noteSeconds = (line: string) => Math.min(10, Math.max(5, line.length / 12))

/** A blank moment between two notes, so the second reads as a new one and not as the first changing */
const NOTE_GAP = 400

/** Notes waiting to be said; the one on show with the milliseconds it has left; its timer, or the gap's */
const notes: { line: string; seconds: number }[] = []
let showing: { left: number; since: number } | null = null
let noting: ReturnType<typeof setTimeout> | undefined
/** While the map or the closing card hides the note, its time stands still */
let held = false

function nextNote() {
  noting = undefined
  const next = notes.shift()
  set({ note: next?.line ?? null })
  showing = next ? { left: next.seconds * 1000, since: Date.now() } : null
  countDown()
}

function countDown() {
  if (!showing || held) return
  showing.since = Date.now()
  noting = setTimeout(endNote, showing.left)
}

function endNote() {
  showing = null
  set({ note: null })
  noting = notes.length ? setTimeout(nextNote, NOTE_GAP) : undefined
}

/**
 * Says a ticked note under whatever else is on show, after any note already being said, each for its own time
 * (`noteSeconds`), so a queue of them takes as long as it needs
 */
export function sayNote(line: string, seconds = noteSeconds(line)) {
  notes.push({ line, seconds })
  if (!noting && !showing) nextNote()
}

/** The note is hidden (true) or shown again (false): the time it has left only runs while it can be read */
export function holdNotes(on: boolean) {
  if (on === held) return
  held = on
  if (!on) return countDown()
  if (!showing || !noting) return
  clearTimeout(noting)
  noting = undefined
  showing.left = Math.max(0, showing.left - (Date.now() - showing.since))
}

/** A ping of hot and cold has sounded (or would have, with the sound off) */
export const beat = () => set({ beat: news.beat + 1 })

/** Puts up the closing card, or takes it down */
export function showEnding(on: boolean) {
  set({ ending: on })
}

export function huntNews(): HuntNews {
  return news
}

/** Quiet again: nothing said, no card (on going indoors, and in tests) */
export function hush() {
  timers.forEach(clearTimeout)
  timers = []
  clearTimeout(noting)
  noting = undefined
  showing = null
  held = false
  notes.length = 0
  set({ line: null, note: null, ending: false })
}

export function useHuntNews<T>(pick: (n: HuntNews) => T): T {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => pick(news),
    () => pick(news)
  )
}
