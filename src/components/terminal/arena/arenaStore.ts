import { useSyncExternalStore } from 'react'
import type { Life } from './meta'
import type { ShopView } from './merchant'
import type { CharacterId, Choice, DamageSource, GemKind, Perks, PerkId, UpgradeId } from './types'

/** A damage number on screen, in CSS pixels from the canvas's top left */
export type Popup = { id: number; x: number; y: number; text: string; crit: boolean; born: number }

/** What the HUD shows. Written by Arena.tsx (about ten times a second, and at once when cards or the end appear). */
export type Hud = {
  hp: number
  maxHp: number
  level: number
  xp: number
  xpNeed: number
  /** Seconds survived */
  t: number
  kills: number
  choices: Choice[] | null
  over: null | 'won' | 'lost'
  /** Big text across the middle for a moment: "KERNEL PANIC INCOMING", "+1 LEVEL"… */
  banner: { text: string; tone: 'info' | 'danger' | 'gold'; until: number } | null
  /** Boss health 0..1, or null while there is no boss */
  boss: number | null
  /** Upgrades owned and their levels, in the order taken */
  owned: [UpgradeId, number][]
  /** A chest is open: names roll past, then these are the prize */
  chest: { got: UpgradeId[]; oc: UpgradeId[]; opened: number } | null
  /** Limit-break stacks per item, and a swap waiting for the "drop which?" answer (options = owned items of that kind) */
  overclock: Partial<Record<UpgradeId, number>>
  swap: { incoming: UpgradeId; options: UpgradeId[]; card: boolean } | null
  /** Gold in the purse, what the next world chest costs, and whether one is within reach */
  gold: number
  chestPrice: number
  chestNear: boolean
  /** The travelling dealer while it stands in the arena (where, seconds left, in reach), its open shop, and the goodbye it just said */
  dealer: { x: number; z: number; left: number; near: boolean } | null
  shop: ShopView | null
  dealerSay: { text: string; until: number } | null
  /** 0..1, red edge of the screen after a hit */
  hurt: number
  /** Time of the last hit landed, for the crosshair's hit marker */
  hitAt: number
  /** Time of the last kill: the marker turns red */
  killAt: number
  /** Colour pop over the whole screen: when, which hue (degrees), how strong (0..1) */
  popAt: number
  popHue: number
  popPower: number
  /** Kills without a 2.5 s gap */
  streak: number
  lastPickup: GemKind | null
  best: { t: number; kills: number; won: boolean } | null
  popups: Popup[]
  rerolls: number
  /** Root shards banked, and earned by the run that just ended */
  shards: number
  earned: number
  perks: Perks
  /** Damage by source this run, the "so close" line, and the achievements this run completed */
  damage: Partial<Record<DamageSource, number>>
  nearMiss: string | null
  newly: { name: string; reward: string }[]
  character: CharacterId
  unlocked: CharacterId[]
  done: string[]
  life: Life
}

const EMPTY: Hud = {
  hp: 100, maxHp: 100, level: 1, xp: 0, xpNeed: 7, t: 0, kills: 0, choices: null, over: null, banner: null, boss: null,
  owned: [], chest: null, overclock: {}, swap: null, gold: 0, chestPrice: 0, chestNear: false, dealer: null, shop: null, dealerSay: null, hurt: 0, hitAt: 0, killAt: 0, popAt: 0, popHue: 150, popPower: 0, streak: 0, lastPickup: null, best: null, popups: [],
  rerolls: 0, shards: 0, earned: 0, perks: {},
  damage: {}, nearMiss: null, newly: [], character: 'root', unlocked: ['root'], done: [],
  life: { runs: 0, kills: 0, wins: 0, bestT: 0, bestStreak: 0, evolutions: 0 },
}

let hud: Hud = EMPTY
const listeners = new Set<() => void>()

/** Things the HUD and the keys can ask of the run; Arena.tsx fills them in while it is mounted */
export const actions: {
  choose: (index: number) => void
  /** The swap picker's answer: drop this owned item for the incoming one */
  drop: (id: UpgradeId) => void
  /** Back out of the swap picker */
  cancelSwap: () => void
  /** E next to a world chest: pay and open it */
  openChest: () => void
  /** Close the opening ceremony and go on */
  collect: () => void
  /** E next to the dealer: open the shop; leave it again; buy tile `index`; reroll the stock */
  openShop: () => void
  closeShop: () => void
  buyItem: (index: number) => void
  rerollShop: () => void
  retry: () => void
  quit: () => void
  reroll: () => void
  buy: (perk: PerkId) => boolean
  /** Every perk back to level 0 for its shards */
  refund: () => void
  pick: (character: CharacterId) => void
} = {
  choose: () => {},
  drop: () => {},
  cancelSwap: () => {},
  openChest: () => {},
  collect: () => {},
  openShop: () => {},
  closeShop: () => {},
  buyItem: () => {},
  rerollShop: () => {},
  reroll: () => {},
  buy: () => false,
  refund: () => {},
  pick: () => {},
  retry: () => {},
  quit: () => {},
}

export const arenaStore = {
  get: () => hud,
  set(partial: Partial<Hud>) {
    hud = { ...hud, ...partial }
    listeners.forEach((l) => l())
  },
  reset: () => arenaStore.set({ ...EMPTY, best: hud.best }),
  subscribe(l: () => void) {
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  },
}

export function useArena<T>(pick: (h: Hud) => T): T {
  return useSyncExternalStore(arenaStore.subscribe, () => pick(hud), () => pick(EMPTY))
}

const BEST_KEY = 'arena-best'

/** Best run so far, kept in this browser */
export function loadBest(): Hud['best'] {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? 'null')
  } catch {
    return null
  }
}

/** Keeps a run if it beats the best: a win beats any loss, then longer survival, then more kills */
export function saveBest(run: { t: number; kills: number; won: boolean }): boolean {
  const best = loadBest()
  const better = !best || (run.won && !best.won) || (run.won === best.won && (run.t > best.t || (run.t === best.t && run.kills > best.kills)))
  if (better) {
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(run))
    } catch {
      // private mode: fine, just not kept
    }
  }
  return better
}
