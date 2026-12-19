import { near } from './simGrid'
import { slowedUntil } from './simKinds'
import { hurtEnemy, knock } from './simKill'
import { EX, hasExploit } from './exploits'
import { ocMult } from './overclock'
import type { Enemy, PlayerInput, Run, Vec3 } from './types'

const CAND: Enemy[] = []
const BLOCK = { x: 0, y: 1, z: 0 }
const ORBIT_R = 2.4

/** Cron job: the three timed weapons run twice as fast */
const cron = (run: Run) => (hasExploit(run, 'cron') ? EX.cronRate : 1)

/** Cursor orbit: level + 1 blocks circling the player, each hurting an enemy at most every 0.35 s.
 *  bluescreen: a ring of 12 at 3.2 m, double damage, and it knocks back. */
function stepOrbit(run: Run, dt: number, input: PlayerInput) {
  run.orbit += 2.6 * dt
  const lvl = run.upgrades.cursor ?? 0
  const evo = (run.upgrades.bluescreen ?? 0) > 0
  if (lvl === 0 && !evo) return
  const count = evo ? 12 : lvl + 1
  const radius = evo ? 3.2 : ORBIT_R
  const dmg = (14 + 6 * lvl) * (evo ? 2 : 1) * ocMult(run, 'cursor')
  const cd = 0.35 / cron(run)
  for (let i = 0; i < count; i++) {
    const a = run.orbit + (i * Math.PI * 2) / count
    BLOCK.x = input.x + Math.cos(a) * radius
    BLOCK.z = input.z + Math.sin(a) * radius
    for (const e of near(BLOCK.x, BLOCK.z, 3.2, CAND)) {
      if (e.orbitCd > 0 || Math.hypot(e.x - BLOCK.x, e.y - BLOCK.y, e.z - BLOCK.z) > e.r + 0.45) continue
      e.orbitCd = cd
      if (evo) knock(e, Math.cos(a), Math.sin(a), 9)
      hurtEnemy(run, e, dmg, false, e, 'cursor')
    }
  }
}

/** Ping: a shockwave round the player on a timer. ddos: every 0.8 s, 1.6x wider, and it slows what it hits. */
function stepPing(run: Run, dt: number, input: PlayerInput) {
  const lvl = run.upgrades.ping ?? 0
  const evo = (run.upgrades.ddos ?? 0) > 0
  if (lvl === 0 && !evo) return
  run.pingCd -= dt
  if (run.pingCd > 0) return
  run.pingCd = (evo ? 0.8 : 3.4 - 0.35 * lvl) / cron(run)
  const radius = (4 + 1.2 * lvl) * (evo ? 1.6 : 1)
  run.events.push({ type: 'ping', x: input.x, z: input.z, radius })
  for (const e of near(input.x, input.z, radius + 3, CAND)) {
    const dx = e.x - input.x
    const dz = e.z - input.z
    const d = Math.hypot(dx, dz)
    if (d > radius + e.r) continue
    knock(e, dx / (d || 1), dz / (d || 1), 14)
    if (evo) slowedUntil.set(e, run.t + 1.5)
    hurtEnemy(run, e, (18 + 9 * lvl) * ocMult(run, 'ping'), false, e, 'ping')
  }
}

/** A random living enemy within `range` of the player, picked without allocating */
function pickRandom(run: Run, input: PlayerInput, range: number): Enemy | null {
  let pick: Enemy | null = null
  let seen = 0
  for (const e of run.enemies) {
    if (e.dead || Math.hypot(e.x - input.x, e.z - input.z) > range) continue
    seen++
    if (run.rng() * seen < 1) pick = e
  }
  return pick
}

function nearestTo(run: Run, from: Enemy, range: number, used: Enemy[]): Enemy | null {
  let best: Enemy | null = null
  let bestD = range
  for (const e of run.enemies) {
    if (e.dead || used.includes(e)) continue
    const d = Math.hypot(e.x - from.x, e.z - from.z)
    if (d < bestD) {
      best = e
      bestD = d
    }
  }
  return best
}

/** rm -rf: a kill by the lightning has a 25% chance to burst, hurting what is close for half the strike */
function smallBlast(run: Run, e: Enemy, dmg: number) {
  run.events.push({ type: 'explode', x: e.x, y: e.y, z: e.z, radius: 2.5 })
  for (const o of near(e.x, e.z, 5.5, CAND)) {
    if (Math.hypot(o.x - e.x, o.z - e.z) <= 2.5 + o.r) hurtEnemy(run, o, dmg * 0.5, false, o, 'kill9')
  }
}

/** kill -9: lightning from the sky onto a random enemy, then on to level - 1 close neighbours. rmrf: 10 targets. */
function stepZap(run: Run, dt: number, input: PlayerInput) {
  const lvl = run.upgrades.kill9 ?? 0
  const evo = (run.upgrades.rmrf ?? 0) > 0
  if (lvl === 0 && !evo) return
  run.zapCd -= dt
  if (run.zapCd > 0) return
  run.zapCd = (1.6 - 0.18 * lvl) / cron(run)
  const first = pickRandom(run, input, 22)
  if (!first) return
  const chain: Enemy[] = [first]
  for (let i = 1; i < (evo ? 10 : lvl); i++) {
    const next = nearestTo(run, chain[chain.length - 1], 7, chain)
    if (!next) break
    chain.push(next)
  }
  const points: Vec3[] = [{ x: first.x, y: first.y + 10, z: first.z }, ...chain.map((e) => ({ x: e.x, y: e.y, z: e.z }))]
  run.events.push({ type: 'zap', points })
  const dmg = (40 + 18 * lvl) * ocMult(run, 'kill9')
  for (const e of chain) {
    hurtEnemy(run, e, dmg, false, e, 'kill9')
    if (evo && e.dead && run.rng() < 0.25) smallBlast(run, e, dmg)
  }
}

export function stepWeapons(run: Run, dt: number, input: PlayerInput) {
  stepOrbit(run, dt, input)
  stepPing(run, dt, input)
  stepZap(run, dt, input)
}
