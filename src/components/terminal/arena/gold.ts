import type { EnemyKind } from './types'

/** Gold a kill pays: bigger kinds pay more, elites x5, and everything pays a little more as the run goes on */
const BASE: Record<EnemyKind, number> = { bug: 1, worm: 1, virus: 2, spammer: 2, leak: 3, locker: 4, daemon: 5, boss: 0 }

export const goldFor = (kind: EnemyKind, elite: boolean, t: number) => Math.round(BASE[kind] * (elite ? 5 : 1) * (1 + t / 150))
