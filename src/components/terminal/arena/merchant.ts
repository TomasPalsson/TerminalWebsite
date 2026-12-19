import { RARITY, rarityOf, type Rarity } from './chestRarity'
import { EXPLOIT_IDS } from './exploits'
import { OC_MAX, OC_STAT, OC_STEP } from './overclock'
import { SLOTS, UPGRADES, normalPool, runPerks } from './upgrades'
import type { Run, StockItem, UpgradeId } from './types'

/** The dealer's schedule, in seconds of run time, and how close you must stand */
export const DEALER = { first: 90, every: 120, stay: 40, minDist: 15, maxDist: 25, reach: 3.2 }

/** Prices before the time scale: a card by rarity, a limit-break stack, a heal, an exploit */
const BASE = { common: 40, rare: 60, epic: 90, oc: 80, heal: 35, exploit: 260 }
const REROLL_BASE = 12
/** Share of the max HP a Hotfix heals */
export const HEAL_SHARE = 0.6
const EXPLOIT_CHANCE = 0.35

export const QUIPS = [
  'Fresh exploits. No refunds.',
  'Everything here fell off a server.',
  'Cash only. Gold, I mean.',
  "I don't ask where your gold came from.",
  'sudo make me a sale.',
  'Zero-days, slightly used.',
  'Careful. Some of it bites.',
  'You look like you need a patch.',
]
export const BYES = ['Process terminated. See you.', 'Gotta bounce. Packets to move.', 'Stay off the logs.', 'Connection lost. Mine, on purpose.']

export type Pick = <T>(list: T[]) => T

/** One shop tile as the HUD shows it */
export type ShopTile = { tag: string; title: string; text: string; price: number; sold: boolean; color: string }
export type ShopView = { quip: string; tiles: ShopTile[]; rerollPrice: number }

/** Run-time price scale, less the Haggler perk; fixed for a visit when it arrives */
export const priceScale = (run: Run) => (1 + run.t / 200) * (1 - 0.04 * (runPerks.get(run)?.haggle ?? 0))

export const rerollPrice = (m: Run['merchant']) => Math.round(REROLL_BASE * m.scale * (1 + m.rerolls))

const ownedAt = (run: Run, id: UpgradeId) => run.upgrades[id] ?? 0
const exploitsFree = (run: Run) => EXPLOIT_IDS.filter((id) => !ownedAt(run, id))
const exploitRoom = (run: Run) => EXPLOIT_IDS.length - exploitsFree(run).length < (SLOTS.exploit ?? 0)

/** Owned guns, weapons and passives that can still take a +1 overclock stack */
const stackable = (run: Run) =>
  (Object.keys(UPGRADES) as UpgradeId[]).filter((id) => OC_STAT[id] && ownedAt(run, id) > 0 && (run.overclock[id] ?? 0) < OC_MAX)

/** Whether an item could still be bought now (a level-up may have maxed it or filled its slots since it was stocked) */
export function sellable(run: Run, item: StockItem): boolean {
  const id = item.id
  if (item.kind === 'heal') return true
  if (id === null) return false
  if (item.kind === 'card') return normalPool(run).some((p) => p.id === id)
  if (item.kind === 'oc') return stackable(run).includes(id)
  return !ownedAt(run, id) && exploitRoom(run)
}

const cardPrice = (id: UpgradeId, scale: number) => {
  const r = rarityOf(id, false)
  return Math.round(BASE[r === 'legendary' ? 'epic' : r] * scale)
}

/** Takes a random normal-pool upgrade (owned ones favoured, like level-ups), skipping the ids in `not` */
function pickCard(run: Run, pick: Pick, not: UpgradeId[]): UpgradeId | null {
  const pool = normalPool(run).filter((p) => !not.includes(p.id))
  const bag = pool.flatMap((p) => (p.w > 1 ? [p.id, p.id] : [p.id]))
  return bag.length ? pick(bag) : null
}

/** 3-4 things: a card, a limit-break stack (else a second card), a heal, an exploit (sometimes, else a third card) */
export function rollStock(run: Run, pick: Pick, roll: () => number, scale: number): StockItem[] {
  const out: StockItem[] = []
  const used: UpgradeId[] = []
  const card = () => {
    const id = pickCard(run, pick, used)
    if (id) {
      used.push(id)
      out.push({ kind: 'card', id, price: cardPrice(id, scale), sold: false })
    }
  }
  card()
  const oc = stackable(run)
  if (oc.length) out.push({ kind: 'oc', id: pick(oc), price: Math.round(BASE.oc * scale), sold: false })
  else card()
  out.push({ kind: 'heal', id: null, price: Math.round(BASE.heal * scale), sold: false })
  const fresh = exploitsFree(run)
  if (fresh.length && exploitRoom(run) && roll() < EXPLOIT_CHANCE) out.push({ kind: 'exploit', id: pick(fresh), price: Math.round(BASE.exploit * scale), sold: false })
  else card()
  return out
}

const RARE: Record<StockItem['kind'], Rarity> = { card: 'common', oc: 'rare', heal: 'common', exploit: 'legendary' }

/** How one item reads on the counter */
export function tileOf(item: StockItem, run: Run): ShopTile {
  const { id } = item
  const rarity = item.kind === 'card' && id ? rarityOf(id, false) : RARE[item.kind]
  const base = { price: item.price, sold: item.sold, color: RARITY[rarity].color }
  if (item.kind === 'heal' || !id) return { ...base, tag: 'HOTFIX', title: 'Hotfix', text: `Heal ${Math.round(HEAL_SHARE * 100)}% of your max HP` }
  const def = UPGRADES[id]
  if (item.kind === 'oc') return { ...base, tag: 'LIMIT BREAK', title: def.name, text: `+1 overclock: +${Math.round(OC_STEP * 100)}% ${OC_STAT[id]?.label ?? 'power'}` }
  const next = item.kind === 'card' ? ownedAt(run, id) + 1 : 1
  return { ...base, tag: item.kind === 'exploit' ? 'EXPLOIT' : def.kind.toUpperCase(), title: def.name, text: `${next > 1 ? `Lv ${next - 1} -> ${next}: ` : ''}${def.text(next)}` }
}
