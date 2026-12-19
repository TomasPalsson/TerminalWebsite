import { UPGRADES } from './upgrades'
import type { UpgradeId } from './types'

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'

/** Colours of the opening ceremony: grey, blue, purple, gold */
export const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: 'COMMON', color: '#d1d5db' },
  rare: { label: 'RARE', color: '#38bdf8' },
  epic: { label: 'EPIC', color: '#c084fc' },
  legendary: { label: 'LEGENDARY', color: '#facc15' },
}

/** passive < gun < weapon < evolution = exploit; a +1 overclock counts as rare; a five-prize jackpot lifts every prize one step */
export function rarityOf(id: UpgradeId, jackpot: boolean, overclock = false): Rarity {
  const base = overclock ? 1 : { bonus: 0, passive: 0, gun: 1, weapon: 2, evolution: 3, exploit: 3 }[UPGRADES[id].kind]
  return (['common', 'rare', 'epic', 'legendary'] as const)[Math.min(3, base + (jackpot ? 1 : 0))]
}

export const isJackpot = (got: UpgradeId[]) => got.length >= 5
