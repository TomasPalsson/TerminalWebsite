import { EXPLOIT_IDS } from './exploits'
import { addOverclock, runPerks, SLOTS, evolutionReady, normalPool, overclockable, applyUpgrade } from './upgrades'
import type { Run, UpgradeId } from './types'

/** One prize of a chest: what it is, and how it must be handled */
export type Prize = { id: UpgradeId; evo?: boolean; oc?: boolean; swap?: boolean }

/** Chance that a chest gives an exploit while the build still has things to level */
const EARLY_EXPLOIT = 0.12
/** Chance of an exploit swap (not a plain overclock) when exploit slots are full and the build is done */
const FULL_SWAP = 0.35

const pick = <T>(run: Run, list: T[]): T => list[Math.floor(run.rng() * list.length)]

const freshExploits = (run: Run) => EXPLOIT_IDS.filter((id) => !run.upgrades[id])
const exploitsOwned = (run: Run) => EXPLOIT_IDS.length - freshExploits(run).length

/** Rolls one prize, never nothing: evolution, else exploit (always, once the build is finished), else item, else overclock, else gold */
export function rollPrize(run: Run): Prize {
  const evo = evolutionReady(run)
  if (evo) return { id: evo, evo: true }
  const pool = normalPool(run)
  const fresh = freshExploits(run)
  const room = exploitsOwned(run) < (SLOTS.exploit ?? 0)
  if (fresh.length > 0) {
    if (pool.length === 0 && room) return { id: pick(run, fresh) }
    if (pool.length > 0 && room && run.rng() < EARLY_EXPLOIT + 0.03 * (runPerks.get(run)?.exploit ?? 0)) return { id: pick(run, fresh) }
    if (pool.length === 0 && !room && run.rng() < FULL_SWAP) return { id: pick(run, fresh), swap: true }
  }
  if (pool.length > 0) {
    let roll = run.rng() * pool.reduce((a, p) => a + p.w, 0)
    let i = 0
    while (i < pool.length - 1 && roll >= pool[i].w) roll -= pool[i++].w
    return { id: pool[i].id }
  }
  const oc = overclockable(run)
  return oc.length ? { id: pick(run, oc), oc: true } : { id: 'bounty' }
}

/** Applies a prize. A swap is left for the picker (the exploit does not fit) */
export function grantPrize(run: Run, p: Prize) {
  if (p.swap) return
  if (p.oc) addOverclock(run, p.id)
  else applyUpgrade(run, p.id)
}
