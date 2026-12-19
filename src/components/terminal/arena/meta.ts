import { CHARACTER_IDS } from './characters'
import { PERKS, PERK_IDS, isLocked, nextCost, spentOn } from './storeItems'
import type { CharacterId, PerkId, Perks, Run } from './types'

/** Lifetime totals the achievements read */
export type Life = { runs: number; kills: number; wins: number; bestT: number; bestStreak: number; evolutions: number }
export type Meta = { shards: number; perks: Perks; character: CharacterId; unlocked: CharacterId[]; done: string[]; life: Life }

const LIFE_KEYS: (keyof Life)[] = ['runs', 'kills', 'wins', 'bestT', 'bestStreak', 'evolutions']

const KEY = 'arena-meta'

export { PERKS }

export const emptyMeta = (): Meta => ({
  shards: 0, perks: {}, character: 'root', unlocked: ['root'], done: [],
  life: { runs: 0, kills: 0, wins: 0, bestT: 0, bestStreak: 0, evolutions: 0 },
})
const empty = emptyMeta

/** Saved meta, or an empty one when there is no browser, no save, or the save is damaged */
export function loadMeta(): Meta {
  if (typeof window === 'undefined') return empty()
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? 'null')
    const meta = empty()
    if (typeof raw?.shards === 'number' && raw.shards >= 0) meta.shards = Math.floor(raw.shards)
    for (const id of PERK_IDS) {
      const level = raw?.perks?.[id]
      if (Number.isInteger(level) && level > 0) meta.perks[id] = Math.min(level, PERKS[id].max)
    }
    const known = (id: unknown): id is CharacterId => CHARACTER_IDS.includes(id as CharacterId)
    if (Array.isArray(raw?.unlocked)) meta.unlocked = ['root', ...CHARACTER_IDS.filter((id) => id !== 'root' && raw.unlocked.includes(id))]
    if (known(raw?.character) && meta.unlocked.includes(raw.character)) meta.character = raw.character
    if (Array.isArray(raw?.done)) meta.done = raw.done.filter((id: unknown) => typeof id === 'string')
    for (const k of LIFE_KEYS) {
      const v = raw?.life?.[k]
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) meta.life[k] = v
    }
    return meta
  } catch {
    return empty()
  }
}

export function saveMeta(m: Meta) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(KEY, JSON.stringify(m))
  } catch {
    // storage full or blocked: the run still works, it just is not remembered
  }
}

/** Root shards a finished run earns: kills, levels and time, doubled for a win */
export function shardsFor(run: Run): number {
  return Math.round((run.kills / 8 + run.level * 3 + Math.floor(run.t / 10)) * (run.over === 'won' ? 2 : 1))
}

/** The meta after buying the next level of a perk, or null when it is maxed, locked or too expensive */
export function buyPerk(m: Meta, id: PerkId): Meta | null {
  const level = m.perks[id] ?? 0
  const cost = nextCost(id, level)
  if (cost === null || m.shards < cost || isLocked(id, m)) return null
  return { ...m, shards: m.shards - cost, perks: { ...m.perks, [id]: level + 1 } }
}

/** Every perk back to level 0, every shard paid returned at today's prices */
export function refundAll(m: Meta): Meta {
  const back = PERK_IDS.reduce((sum, id) => sum + spentOn(id, m.perks[id] ?? 0), 0)
  return { ...m, shards: m.shards + back, perks: {} }
}
