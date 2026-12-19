import type { CharacterId, UpgradeId } from './types'

/** Who you can play as. `start` is applied once at level 1 when the run begins, in this order. */
export const CHARACTERS: Record<CharacterId, { name: string; text: string; start: UpgradeId[] }> = {
  root: { name: 'root', text: 'Just the blaster. Nothing to lose.', start: [] },
  sysadmin: { name: 'sysadmin', text: 'Starts with Ping and +25 max HP.', start: ['ping', 'sudo'] },
  hacker: { name: 'hacker', text: 'Starts with kill -9 and Lucky byte.', start: ['kill9', 'crit'] },
  intern: { name: 'intern', text: 'Starts with Cursor orbit, Turbo and Cache.', start: ['cursor', 'turbo', 'cache'] },
}

export const CHARACTER_IDS = Object.keys(CHARACTERS) as CharacterId[]
