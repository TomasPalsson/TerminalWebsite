import { useEffect, useState, useSyncExternalStore } from 'react'
import { OC_STAT, OC_STEP } from './overclock'
import { pilot } from './pilot'
import { UPGRADES } from './upgrades'
import { ARENA, type UpgradeId, type UpgradeKind } from './types'

export const mmss = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`

/** Short name for a tile: initials of a many-word name, else its first three letters */
export function monogram(id: UpgradeId): string {
  const words = UPGRADES[id].name.split(/[\s\-()]+/).filter(Boolean)
  return (words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 3) : words[0].slice(0, 3)).toUpperCase()
}

/** What one overclock stack of an item does, for cards and prizes */
export const overclockLine = (id: UpgradeId) => `+1 OVERCLOCK: +${Math.round(OC_STEP * 100)}% ${OC_STAT[id]?.label ?? 'power'}`

/** Three shades of green, so a card's kind reads at a glance */
export const KIND_STYLE: Record<UpgradeKind, { tag: string; text: string; border: string }> = {
  gun: { tag: 'GUN', text: 'text-terminal', border: 'border-terminal' },
  weapon: { tag: 'WEAPON', text: 'text-green-200', border: 'border-green-200' },
  passive: { tag: 'PASSIVE', text: 'text-gray-300', border: 'border-gray-400' },
  evolution: { tag: 'EVOLUTION', text: 'text-[var(--gold)]', border: 'border-[var(--gold)]' },
  bonus: { tag: 'BONUS', text: 'text-[var(--gold)]', border: 'border-[var(--gold)]' },
  exploit: { tag: 'EXPLOIT', text: 'text-[#ff3df2]', border: 'border-[#ff3df2]' },
}

/** Glow behind a card, by kind */
export const KIND_GLOW: Record<UpgradeKind, string> = {
  gun: '0 0 18px rgb(0 255 65 / 0.35)',
  weapon: '0 0 18px rgb(187 247 208 / 0.3)',
  passive: '0 0 10px rgb(156 163 175 / 0.25)',
  evolution: '0 0 32px var(--gold)',
  bonus: '0 0 14px var(--gold)',
  exploit: '0 0 30px #ff3df2',
}

/** Seconds into a run at which a swarm surge arrives, and when the boss does */
export const SURGES = [60, 150, 240]
export const BOSS_AT = ARENA.bossAt

/** The next thing to dread: which, and how many seconds away (null once the boss is out) */
export function nextThreat(t: number): { label: 'SURGE' | 'BOSS'; left: number } | null {
  const surge = SURGES.find((s) => s > t)
  if (surge !== undefined) return { label: 'SURGE', left: surge - t }
  return t < BOSS_AT ? { label: 'BOSS', left: BOSS_AT - t } : null
}

const subscribeLock = (l: () => void) => {
  document.addEventListener('pointerlockchange', l)
  return () => document.removeEventListener('pointerlockchange', l)
}

/** Whether the player is jacked in: the mouse captured, or playing on without the lock where it was refused */
export const useLocked = () => useSyncExternalStore(subscribeLock, () => pilot.locked, () => false)

export const canvasEl = () => document.querySelector('canvas')

/** Back to aiming: a click or a key is the gesture the browser wants for this */
export function relock() {
  try {
    Promise.resolve(canvasEl()?.requestPointerLock()).catch(() => {})
  } catch {
    // Refused: playing on without the lock (see playerInput)
  }
}

/** Lets go of the mouse while something on screen needs clicking */
export function useFreeMouse(needed: boolean) {
  useEffect(() => {
    if (needed && document.pointerLockElement) document.exitPointerLock()
  }, [needed])
}

/** Calls `fn` for a key press (by KeyboardEvent.code) while `on` */
export function useKeys(on: boolean, keys: Record<string, () => void>) {
  useEffect(() => {
    if (!on) return
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return
      const fn = keys[e.code]
      if (!fn) return
      e.preventDefault()
      fn()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [on, keys])
}

/**
 * How long a timed thing has been up: 'in' until `fadeAt` ms before it ends, then 'out', then 'gone'.
 * `key` is whatever object names the thing, so a new one starts again.
 */
export function useLifetime(key: object | null, remainingMs: () => number, fadeMs = 350): 'in' | 'out' | 'gone' {
  const [seen, setSeen] = useState<{ key: object; stage: 'out' | 'gone' } | null>(null)
  useEffect(() => {
    if (!key) return
    const left = remainingMs()
    const out = setTimeout(() => setSeen({ key, stage: 'out' }), Math.max(0, left - fadeMs))
    const gone = setTimeout(() => setSeen({ key, stage: 'gone' }), Math.max(0, left))
    return () => {
      clearTimeout(out)
      clearTimeout(gone)
    }
  }, [key, remainingMs, fadeMs])
  return seen && seen.key === key ? seen.stage : 'in'
}
