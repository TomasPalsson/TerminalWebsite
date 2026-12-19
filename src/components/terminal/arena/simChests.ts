import { openChest, settleLevels } from './simGems'
import { runPerks } from './upgrades'
import { ARENA, type Run, type WorldChest } from './types'

/** Walk this close (metres) to open one */
export const CHEST_REACH = 2.5
const START_CHESTS = 6
const MAX_CHESTS = 8
/** Seconds between new chests appearing while under the cap */
const EVERY = 22
const SPACING = 10

/** Chests get their own seeded stream so the main one (and every existing replay) stays as it was */
const state = new WeakMap<Run, { rng: () => number; timer: number; nextId: number }>()

/** What the next chest costs: the first is free, then it climbs with every one bought */
export const chestPrice = (bought: number, haggle = 0) =>
  bought <= 0 ? 0 : Math.round((20 + 16 * (bought - 1) + 3 * (bought - 1) ** 2) * (1 - 0.04 * haggle))

/** What the next chest costs this run: the price curve less the Haggler perk */
export const priceFor = (run: Run) => chestPrice(run.chestsBought, runPerks.get(run)?.haggle ?? 0)

function place(run: Run, s: { rng: () => number; nextId: number }) {
  const rng = s.rng
  for (let tries = 0; tries < 40; tries++) {
    const a = rng() * Math.PI * 2
    const d = 9 + rng() * 31
    const x = Math.sin(a) * d
    const z = Math.cos(a) * d
    const clear = ARENA.pads.every((p) => Math.hypot(p.x - x, p.z - z) > 5) && run.chests.every((c) => Math.hypot(c.x - x, c.z - z) > SPACING)
    if (!clear) continue
    run.chests.push({ id: s.nextId++, x, z })
    return
  }
}

export function initChests(run: Run, rng: () => number) {
  // Own ids too: run.nextId is shared with enemies and bolts, and taking from it would shift every replay
  const s = { rng, timer: EVERY, nextId: 1_000_000 }
  state.set(run, s)
  for (let i = 0; i < START_CHESTS; i++) place(run, s)
}

/** A new chest every few seconds while fewer than the cap are standing */
export function stepChests(run: Run, dt: number) {
  const s = state.get(run)
  if (!s || run.chests.length >= MAX_CHESTS) return
  s.timer -= dt
  if (s.timer > 0) return
  s.timer = EVERY
  place(run, s)
}

/** The chest within reach of the player, if any (the closest) */
export function chestInReach(run: Run): WorldChest | null {
  let best: WorldChest | null = null
  let bd = CHEST_REACH
  for (const c of run.chests) {
    const d = Math.hypot(c.x - run.player.x, c.z - run.player.z)
    if (d <= bd) [bd, best] = [d, c]
  }
  return best
}

/** E: pays for the chest in reach and starts the ceremony. False when nothing is near, the gold falls short, or the run is busy. */
export function tryOpenChest(run: Run): boolean {
  if (run.choices || run.over || run.ceremony) return false
  const chest = chestInReach(run)
  const price = priceFor(run)
  if (!chest || run.gold < price) return false
  run.gold -= price
  run.chestsBought++
  run.chests.splice(run.chests.indexOf(chest), 1)
  openChest(run)
  return true
}

/** The player closed the ceremony: the run goes on (level-ups that waited behind it come up now) */
export function collectChest(run: Run) {
  if (!run.ceremony) return
  const { swap } = run.ceremony
  run.ceremony = null
  if (swap) run.swap = { incoming: swap, card: false }
  settleLevels(run)
}
