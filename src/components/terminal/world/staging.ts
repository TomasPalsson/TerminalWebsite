import { useSyncExternalStore } from 'react'
import type { RootState } from '@react-three/fiber'
import type { Object3D } from 'three'
import type { Scans } from './scans'

/**
 * Building the world ahead of the door. Once somebody gets up to walk, the world is put together out of sight, one
 * piece at a time in the gaps between pictures, so that the door finds it standing. See Backstage.tsx.
 */

/** How far one visit's world has got; World writes it as it is drawn up, the stage hand (Backstage) reads it */
export type Progress = {
  /** Pieces that have been through React so far */
  built: number
  /** The pictures laid over everything, once they have come */
  scans: Scans | null
}
export const noProgress = (): Progress => ({ built: 0, scans: null })

/** The world saying how far it has got */
export function noteBuilt(progress: Progress, pieces: number, scans: Scans) {
  progress.built = Math.max(progress.built, pieces)
  progress.scans = scans
}

/** What the world's code tells the stage hand about itself when it arrives, which is later than the hand does */
type Bill = {
  /** Pieces there are in all */
  total: number
  /** Has the shaders of piece `piece` (counted from 1) compiled; `wings` is the world's outermost group */
  warm: ((three: RootState, wings: Object3D, piece: number, scans: Scans) => void) | null
}
export const backstage: Bill = { total: Infinity, warm: null }

let wanted = false
const watchers = new Set<() => void>()
const watch = (watcher: () => void) => {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

/**
 * Says the door may be next. From then on a world is kept built behind it, also after coming home: who has been out
 * once tends to go again.
 */
export function wantWorld() {
  if (wanted) return
  wanted = true
  watchers.forEach((watcher) => watcher())
}

export const useWorldWanted = () => useSyncExternalStore(watch, () => wanted, () => false)

/** Two ways to be called back: when the page has nothing better to do, or as soon as it can draw a breath */
export type Slots = { idle: (run: () => void) => () => void; soon: (run: () => void) => () => void }

/** Longest a piece waits for a quiet moment on a machine that never has one */
const PATIENCE_MS = 300

export const browserSlots: Slots = {
  idle: (run) => {
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(run, 60)
      return () => clearTimeout(timer)
    }
    const handle = requestIdleCallback(run, { timeout: PATIENCE_MS })
    return () => cancelIdleCallback(handle)
  },
  soon: (run) => {
    const timer = setTimeout(run, 0)
    return () => clearTimeout(timer)
  },
}

/**
 * Calls `then` once, in a gap of its own, when `ready` says yes; asks again in the next gap for as long as it says no.
 * `patient` waits for idle moments (somebody is still walking about indoors); otherwise the gaps are as short as they
 * can be while still letting a picture through. Returns how to call it off.
 */
export function whenReady(ready: () => boolean, then: () => void, patient: boolean, slots: Slots = browserSlots): () => void {
  let cancel = () => {}
  let off = false
  const ask = () => {
    cancel = (patient ? slots.idle : slots.soon)(() => {
      if (off) return
      if (ready()) then()
      else ask()
    })
  }
  ask()
  return () => {
    off = true
    cancel()
  }
}
