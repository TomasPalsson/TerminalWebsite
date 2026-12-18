import type { Quality } from '../../quality'

/**
 * What Yule costs on each kind of device. The lad of the day and the cat are one skinned mesh each on every tier
 * (they are the surprise, and the cat is posed once a showing), the lad coarser on low and minimal; what thins out is
 * everything that is many: sparks, dancers, prints in the snow, the lads gathered by the elf rock.
 */
export type YuleTier = {
  /** Sparks in the rockets over the far shore, in all */
  sparks: number
  /** Elf lights dancing round the rock on the thirteenth */
  dancers: number
  /** Boot prints leading off to the mountains */
  prints: number
  /** The lad of the day built coarser (about 2.9k triangles instead of 6.6k) */
  coarse: boolean
  /** Lads standing together by the elf rock, at most (about 2.9k triangles each, all in one draw call) */
  gathered: number
}

const TIERS: Record<Quality, YuleTier> = {
  high: { sparks: 420, dancers: 26, prints: 120, gathered: 12, coarse: false },
  medium: { sparks: 300, dancers: 20, prints: 90, gathered: 10, coarse: false },
  low: { sparks: 160, dancers: 12, prints: 60, gathered: 6, coarse: true },
  minimal: { sparks: 80, dancers: 8, prints: 36, gathered: 3, coarse: true },
}

export const yuleTier = (quality: Quality): YuleTier => TIERS[quality]
