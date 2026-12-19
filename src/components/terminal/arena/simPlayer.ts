import { killEnemy } from './simKill'
import { panicBlast } from './simExploits'
import type { Run } from './types'

const REVIVE_CLEAR = 10

/** Extra life: back at half health, short grace, everything small near the player blown away */
function revive(run: Run) {
  run.revives--
  run.hp = run.stats.maxHp * 0.5
  run.iframes = 2
  run.shots.length = 0
  for (const e of run.enemies) {
    if (e.dead || e.kind === 'boss') continue
    if (Math.hypot(e.x - run.player.x, e.z - run.player.z) < REVIVE_CLEAR) killEnemy(run, e)
  }
  run.events.push({ type: 'revive' })
}

/** Every way the player gets hurt goes through here: armor, grace time, the hurt event, and dying (or reviving) */
export function hurtPlayer(run: Run, raw: number) {
  const dmg = raw * run.stats.armor
  run.hp -= dmg
  run.iframes = 0.5
  run.events.push({ type: 'hurt', dmg })
  if (run.hp > 0) return panicBlast(run)
  if (run.revives > 0) return revive(run)
  run.over = 'lost'
  run.events.push({ type: 'over', won: false })
}
