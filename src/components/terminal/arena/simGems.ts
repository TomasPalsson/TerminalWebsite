import { killEnemy } from './simKill'
import { grantPrize, rollPrize } from './chestPrize'
import { rollChoices, runPerks } from './upgrades'
import type { Gem, PlayerInput, Run, UpgradeId } from './types'

// Early levels come as quickly as ever; late ones stretch out, so a strong run lands in the 30s by the boss, not near 50
export const xpNeed = (level: number) => Math.round(5 + 1.6 * level ** 1.65)

const COLLECT = 0.8

/** Rolls the prizes, applies them and starts the opening ceremony (the run waits until it is collected) */
export function openChest(run: Run) {
  const got: UpgradeId[] = []
  const oc: UpgradeId[] = []
  let swap: UpgradeId | null = null
  // Mostly one prize, sometimes three, rarely five: the slot machine has to pay out big now and then
  const roll = run.rng()
  const luck = runPerks.get(run)?.luck ?? 0
  const n = roll < 0.05 + 0.01 * luck ? 5 : roll < 0.25 + 0.03 * luck ? 3 : 1
  for (let i = 0; i < n; i++) {
    const prize = rollPrize(run)
    grantPrize(run, prize)
    if (prize.evo) run.events.push({ type: 'evolve', id: prize.id })
    if (prize.oc) oc.push(prize.id)
    if (prize.swap) swap = prize.id
    got.push(prize.id)
    // one picker per chest: a second swap would have nothing to wait on
    if (swap) break
  }
  run.ceremony = { got, oc, swap }
  run.events.push({ type: 'chest', got, oc })
}

const BOMB_RADIUS = 18

/** Bomb gem: every non-boss enemy near the player dies as a normal kill (leak bugs spawned on the way go too) */
function bomb(run: Run) {
  run.events.push({ type: 'bomb', x: run.player.x, z: run.player.z })
  for (let i = 0; i < run.enemies.length; i++) {
    const e = run.enemies[i]
    if (e.dead || e.kind === 'boss') continue
    if (Math.hypot(e.x - run.player.x, e.z - run.player.z) <= BOMB_RADIUS) killEnemy(run, e)
  }
}

function collect(run: Run, g: Gem) {
  run.streak++
  run.streakT = 0
  run.events.push({ type: 'pickup', kind: g.kind, streak: run.streak })
  if (g.kind === 'xp') run.xp += g.value * run.stats.xpGain
  else if (g.kind === 'chest') openChest(run)
  else if (g.kind === 'heart') run.hp = Math.min(run.stats.maxHp, run.hp + 30)
  else if (g.kind === 'bomb') bomb(run)
  else for (const o of run.gems) o.pulled = true
}

/** Gems near the player are pulled in, faster and faster, and collected on arrival */
export function stepGems(run: Run, dt: number, input: PlayerInput) {
  run.streakT += dt
  if (run.streakT > 1.2) run.streak = 0
  const reach = run.stats.pickup
  let w = 0
  for (let i = 0; i < run.gems.length; i++) {
    const g = run.gems[i]
    g.age += dt
    if (!g.pulled && Math.hypot(g.x - input.x, g.z - input.z) < reach) g.pulled = true
    if (g.pulled) {
      g.speed = Math.max(g.speed, 6) + 40 * dt
      const dx = input.x - g.x
      const dy = input.y - g.y
      const dz = input.z - g.z
      const d = Math.hypot(dx, dy, dz)
      if (d < COLLECT || d < g.speed * dt) {
        collect(run, g)
        continue
      }
      g.x += (dx / d) * g.speed * dt
      g.y += (dy / d) * g.speed * dt
      g.z += (dz / d) * g.speed * dt
    }
    run.gems[w++] = g
  }
  // a magnet gem collected above may have pulled gems we already passed: fine, they move next step
  run.gems.length = w
}

/** Turns banked xp into levels, and levels owed into cards (or a small heal when nothing is left to offer) */
export function settleLevels(run: Run) {
  while (run.xp >= run.xpNeed) {
    run.xp -= run.xpNeed
    run.level++
    run.xpNeed = xpNeed(run.level)
    run.pending++
    run.events.push({ type: 'levelup', level: run.level })
  }
  while (run.pending > 0 && !run.choices && !run.ceremony && !run.swap) {
    const cards = rollChoices(run)
    if (cards.length > 0) run.choices = cards
    else {
      run.hp = Math.min(run.stats.maxHp, run.hp + 20)
      run.pending--
    }
  }
}
