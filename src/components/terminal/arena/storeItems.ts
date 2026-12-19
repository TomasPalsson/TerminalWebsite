import type { Life, Meta } from './meta'
import type { PerkId } from './types'

export type Category = 'offense' | 'defense' | 'economy' | 'chaos'
export const CATEGORIES: Category[] = ['offense', 'defense', 'economy', 'chaos']

export type Perk = {
  name: string
  cat: Category
  max: number
  cost: (level: number) => number
  /** What the level just bought does */
  text: string
  /** Locked until the player has done this: shown on the card */
  lock?: { text: string; ok: (life: Life) => boolean }
}

/** Price of level n (0-based): `base` * `grow`^n, rounded to 5. Steep on purpose: the whole store is ~25 good runs of shards. */
const curve = (base: number, grow: number) => (level: number) => Math.round((base * grow ** level) / 5) * 5

const perk = (cat: Category, name: string, text: string, max: number, base: number, grow: number, lock?: Perk['lock']): Perk =>
  ({ cat, name, text, max, cost: curve(base, grow), lock })

export const PERKS: Record<PerkId, Perk> = {
  damage: perk('offense', 'Sharper bolts', '+6% damage', 6, 120, 1.55),
  crit: perk('offense', 'Lucky seed', '+1.5% crit chance', 6, 100, 1.5),
  rate: perk('offense', 'Clock boost', '+3% fire rate', 6, 110, 1.5),
  loadout: perk('offense', 'Preloaded', 'Start every run with a random gun mod', 2, 1500, 2.2, { text: 'Play 5 runs', ok: (l) => l.runs >= 5 }),
  hp: perk('defense', 'Bigger buffer', '+10 max HP', 8, 60, 1.5),
  armor: perk('defense', 'Hardened kernel', '-2.5% damage taken', 6, 120, 1.6),
  regen: perk('defense', 'Self-heal daemon', '+0.25 HP per second', 6, 90, 1.5),
  dash: perk('defense', 'Quick step', '-6% dash cooldown', 5, 80, 1.5, { text: 'Survive 2:00 in one run', ok: (l) => l.bestT >= 120 }),
  revive: perk('defense', 'Backup', 'An extra life: back at half HP, nearby enemies cleared', 2, 2500, 2),
  gold: perk('economy', 'Seed funding', 'Start with +30 gold', 6, 60, 1.45),
  haggle: perk('economy', 'Haggler', '-4% chest prices', 5, 100, 1.6),
  greed: perk('economy', 'Data hoarder', '+10% XP gain', 6, 90, 1.5),
  bounty: perk('economy', 'Bug bounty', '+6% gold from kills', 6, 80, 1.5, { text: 'Play 3 runs', ok: (l) => l.runs >= 3 }),
  pickup: perk('economy', 'Wide net', '+15% pickup radius', 5, 50, 1.5),
  reroll: perk('chaos', 'Second opinion', '+1 level-up reroll per run', 3, 400, 2.3),
  exploit: perk('chaos', 'Zero-day radar', '+3% chance a chest holds an exploit', 5, 300, 1.7, { text: 'Evolve a weapon once', ok: (l) => l.evolutions >= 1 }),
  speed: perk('chaos', 'Overclocked legs', '+3% move speed', 5, 150, 1.55),
  luck: perk('chaos', 'Jackpot daemon', 'Chests give 3 or 5 prizes more often', 5, 250, 1.7, { text: 'Kill 3000 enemies in total', ok: (l) => l.kills >= 3000 }),
}

export const PERK_IDS = Object.keys(PERKS) as PerkId[]

/** What the next level costs, or null when maxed */
export const nextCost = (id: PerkId, level: number): number | null => (level >= PERKS[id].max ? null : PERKS[id].cost(level))

/** Total shards paid for the first `level` levels */
export const spentOn = (id: PerkId, level: number): number => Array.from({ length: level }, (_, i) => PERKS[id].cost(i)).reduce((a, b) => a + b, 0)

/** Every perk's full price, for balance checks */
export const STORE_TOTAL = PERK_IDS.reduce((sum, id) => sum + spentOn(id, PERKS[id].max), 0)

export const isLocked = (id: PerkId, m: Pick<Meta, 'life'>): boolean => PERKS[id].lock?.ok(m.life) === false
