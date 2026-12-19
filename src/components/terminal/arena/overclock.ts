import type { Run, Stats, UpgradeId } from './types'

/** Limit break: every stack of a maxed item adds this share of its main stat, up to OC_MAX stacks */
export const OC_STEP = 0.08
export const OC_MAX = 10

/** What a stack of each item boosts: a Stats key, or a word for the weapons whose power lives in the sim */
export const OC_STAT: Partial<Record<UpgradeId, { stat: keyof Stats | 'weapon'; label: string }>> = {
  rapid: { stat: 'fireRate', label: 'fire rate' },
  heavy: { stat: 'damage', label: 'bolt damage' },
  multi: { stat: 'damage', label: 'bolt damage' },
  pierce: { stat: 'damage', label: 'bolt damage' },
  ricochet: { stat: 'damage', label: 'bolt damage' },
  homing: { stat: 'homing', label: 'steering' },
  bigfont: { stat: 'boltRadius', label: 'bolt size' },
  crit: { stat: 'critMult', label: 'crit damage' },
  segfault: { stat: 'explodeShare', label: 'burst damage' },
  cursor: { stat: 'weapon', label: 'damage' },
  ping: { stat: 'weapon', label: 'damage' },
  kill9: { stat: 'weapon', label: 'damage' },
  fork: { stat: 'weapon', label: 'damage' },
  sudo: { stat: 'maxHp', label: 'max HP' },
  gc: { stat: 'regen', label: 'regen' },
  grep: { stat: 'pickup', label: 'pickup range' },
  turbo: { stat: 'speed', label: 'move speed' },
  cache: { stat: 'xpGain', label: 'XP' },
  firewall: { stat: 'armor', label: 'damage resist' },
}

/** Multiplier a weapon's damage gets from its stacks */
export const ocMult = (run: Run, id: UpgradeId) => 1 + OC_STEP * (run.overclock[id] ?? 0)

/** Multiplies each stat by its stacks (armor shrinks instead: less damage taken) */
export function applyOverclock(s: Stats, oc: Partial<Record<UpgradeId, number>>) {
  for (const [id, n] of Object.entries(oc) as [UpgradeId, number][]) {
    const stat = OC_STAT[id]?.stat
    if (!stat || stat === 'weapon' || !n) continue
    const m = 1 + OC_STEP * n
    if (stat === 'armor') s.armor /= m
    else s[stat] *= m
  }
}
