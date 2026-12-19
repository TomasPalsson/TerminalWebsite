import { settleLevels } from './simGems'
import { PAIRS, UPGRADES, applyUpgrade } from './upgrades'
import type { Run, UpgradeId } from './types'

/** The owned items of the incoming item's kind: what the "drop which?" picker lists */
export function swapOptions(run: Run): UpgradeId[] {
  if (!run.swap) return []
  const kind = UPGRADES[run.swap.incoming].kind
  return (Object.keys(run.upgrades) as UpgradeId[]).filter((id) => UPGRADES[id].kind === kind && (run.upgrades[id] ?? 0) > 0)
}

/**
 * Drops `drop` for the incoming item. The dropped item's level and overclock stacks are gone, and so is its evolution
 * (the evolution is part of the weapon: you gave up the weapon). The new item arrives at level 1. Then the run goes on.
 */
export function resolveSwap(run: Run, drop: UpgradeId) {
  const swap = run.swap
  if (!swap || !swapOptions(run).includes(drop)) return
  delete run.upgrades[drop]
  delete run.overclock[drop]
  for (const p of PAIRS) if (p.weapon === drop) delete run.upgrades[p.into]
  run.swap = null
  applyUpgrade(run, swap.incoming)
  if (swap.card) {
    run.choices = null
    run.pending--
  }
  settleLevels(run)
}

/** Backs out: a level-up goes back to its cards, a chest exploit is forfeited and the run goes on */
export function cancelSwap(run: Run) {
  if (!run.swap) return
  const card = run.swap.card
  run.swap = null
  if (!card) settleLevels(run)
}
