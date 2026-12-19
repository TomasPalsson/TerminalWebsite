import { BYES, DEALER, HEAL_SHARE, QUIPS, priceScale, rerollPrice, rollStock, sellable, tileOf, type Pick, type ShopView } from './merchant'
import { heightAt } from './terrain'
import { addOverclock, applyUpgrade } from './upgrades'
import { ARENA, type Merchant, type Run } from './types'

/** The dealer gets its own seeded stream, so the main one (and every existing replay) stays as it was */
const streams = new WeakMap<Run, () => number>()
const views = new WeakMap<Merchant, ShopView>()

export const newMerchant = (): Merchant => ({ here: false, open: false, visit: 0, nextAt: DEALER.first, leaveAt: 0, x: 0, z: 0, stock: [], quip: QUIPS[0], scale: 1, rerolls: 0 })

export const initMerchant = (run: Run, rng: () => number) => void streams.set(run, rng)

const rng = (run: Run) => streams.get(run) ?? Math.random
const picker = (run: Run): Pick => (list) => list[Math.floor(rng(run)() * list.length)]

/** How far the ground varies within 1.6 m of a spot: the stall wants level ground */
const bumpiness = (x: number, z: number) => {
  const hs = [heightAt(x, z), heightAt(x + 1.6, z), heightAt(x - 1.6, z), heightAt(x, z + 1.6), heightAt(x, z - 1.6)]
  return Math.max(...hs) - Math.min(...hs)
}

const clearOf = (run: Run, x: number, z: number) =>
  ARENA.pads.every((p) => Math.hypot(p.x - x, p.z - z) > 6) && run.chests.every((c) => Math.hypot(c.x - x, c.z - z) > 7)

/** A spot 15-25 m from the player, inside the arena, off the pads and chests: the flattest of 30 tries */
function findSpot(run: Run): { x: number; z: number } | null {
  const r = rng(run)
  let best: { x: number; z: number; bump: number } | null = null
  for (let i = 0; i < 30; i++) {
    const a = r() * Math.PI * 2
    const d = DEALER.minDist + r() * (DEALER.maxDist - DEALER.minDist)
    const x = run.player.x + Math.sin(a) * d
    const z = run.player.z + Math.cos(a) * d
    if (Math.hypot(x, z) > ARENA.radius - 5 || !clearOf(run, x, z)) continue
    const bump = bumpiness(x, z)
    if (!best || bump < best.bump) best = { x, z, bump }
    if (bump < 0.15) break
  }
  return best
}

function arrive(run: Run) {
  const m = run.merchant
  const spot = findSpot(run)
  // No spot this time (hemmed in by the rim): try again in a couple of seconds
  if (!spot) return void (m.nextAt = run.t + 2)
  const pick = picker(run)
  m.here = true
  m.visit++
  m.leaveAt = run.t + DEALER.stay
  m.nextAt = run.t + DEALER.every
  m.x = spot.x
  m.z = spot.z
  m.scale = priceScale(run)
  m.rerolls = 0
  m.quip = pick(QUIPS)
  m.stock = rollStock(run, pick, rng(run), m.scale)
  run.events.push({ type: 'merchant', phase: 'arrive' })
}

function leave(run: Run) {
  const m = run.merchant
  m.here = false
  m.open = false
  run.events.push({ type: 'merchant', phase: 'leave', line: picker(run)(BYES) })
}

/** Arrives at 1:30 and every 2 minutes after, stays 40 s. Never in the last minute before the boss, and gone once it starts. */
export function stepMerchant(run: Run) {
  const m = run.merchant
  if (m.here) {
    if (run.t >= m.leaveAt || run.bossStage > 0) leave(run)
  } else if (run.t >= m.nextAt && run.bossStage === 0 && run.t <= ARENA.bossAt - 60) arrive(run)
}

/** The dealer is standing within reach of the player */
export const dealerInReach = (run: Run) => run.merchant.here && Math.hypot(run.merchant.x - run.player.x, run.merchant.z - run.player.z) <= DEALER.reach

/** E: opens the shop (the run waits). Items that stopped being sellable since they were stocked are dropped. */
export function openShop(run: Run): boolean {
  const m = run.merchant
  if (run.choices || run.over || run.ceremony || run.swap || m.open || !dealerInReach(run)) return false
  m.stock = m.stock.filter((it) => it.sold || sellable(run, it))
  m.quip = picker(run)(QUIPS)
  m.open = true
  views.delete(m)
  return true
}

export function closeShop(run: Run) {
  run.merchant.open = false
}

/** Pays for item `index` and applies it. False when the shop is shut, the item is sold or gone, or the gold falls short. */
export function buyItem(run: Run, index: number): boolean {
  const m = run.merchant
  const item = m.stock[index]
  if (!m.open || !item || item.sold || run.gold < item.price || !sellable(run, item)) return false
  run.gold -= item.price
  item.sold = true
  if (item.kind === 'heal') run.hp = Math.min(run.stats.maxHp, run.hp + run.stats.maxHp * HEAL_SHARE)
  else if (item.kind === 'oc') addOverclock(run, item.id!)
  else applyUpgrade(run, item.id!)
  views.delete(m)
  return true
}

/** A fresh counter for a small fee that climbs with every reroll */
export function rerollStock(run: Run): boolean {
  const m = run.merchant
  const price = rerollPrice(m)
  if (!m.open || run.gold < price) return false
  run.gold -= price
  m.rerolls++
  m.stock = rollStock(run, picker(run), rng(run), m.scale)
  views.delete(m)
  return true
}

/** The overlay's content, rebuilt only when the stock changes so the HUD does not redraw for nothing */
export function shopView(run: Run): ShopView | null {
  const m = run.merchant
  if (!m.open) return null
  let v = views.get(m)
  if (!v) views.set(m, (v = { quip: m.quip, tiles: m.stock.map((it) => tileOf(it, run)), rerollPrice: rerollPrice(m) }))
  return v
}

/** Where the dealer stands, for the HUD marker; null while it is away */
export function dealerView(run: Run) {
  const m = run.merchant
  return m.here ? { x: m.x, z: m.z, left: Math.max(0, m.leaveAt - run.t), near: dealerInReach(run) } : null
}
