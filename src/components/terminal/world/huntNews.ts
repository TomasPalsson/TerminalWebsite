import { useSyncExternalStore } from 'react'

/**
 * What the hunt has to tell the visitor, written by the world and read by the HUD: one short line in the terminal's
 * voice at a time, and whether the closing card is up.
 */
export type HuntNews = {
  /** The line on show, or null */
  line: string | null
  /** Bumps for every line, so the same words said twice still show again */
  nonce: number
  /** The closing card is up */
  ending: boolean
}

let news: HuntNews = { line: null, nonce: 0, ending: false }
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
  set({ line: null, ending: false })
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
