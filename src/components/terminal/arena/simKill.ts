import { SPEC, isHeavy, makeEnemy } from './simEnemy'
import { goldFor } from './gold'
import { EX, hasExploit } from './exploits'
import { ocMult } from './overclock'
import { onKillExploits } from './simExploits'
import { runPerks } from './upgrades'
import { heightAt } from './terrain'
import type { Bolt, DamageSource, Enemy, Gem, GemKind, Run } from './types'

const GEM_CAP = 500

export function spawnBolt(run: Run, p: { x: number; y: number; z: number }, vx: number, vy: number, vz: number, over: Partial<Bolt> = {}): Bolt {
  const s = run.stats
  const b: Bolt = {
    id: run.nextId++, x: p.x, y: p.y, z: p.z, vx, vy, vz, life: 1.4, dmg: s.damage, pierce: s.pierce, bounces: s.bounces,
    radius: s.boltRadius, mini: false, hits: [], ...over,
  }
  run.bolts.push(b)
  return b
}

export function dropGem(run: Run, kind: GemKind, x: number, z: number, value: number) {
  if (kind === 'xp' && run.gems.length >= GEM_CAP) {
    // the floor is full: feed the oldest gem instead of adding another
    const oldest = run.gems.find((g) => g.kind === 'xp')
    if (oldest) {
      oldest.value += value
      return
    }
  }
  // Greedy alloc: xp is worth double and flies to you at once
  const greedy = kind === 'xp' && hasExploit(run, 'vacuum')
  const gem: Gem = { id: run.nextId++, kind, x, y: heightAt(x, z) + 0.5, z, value: greedy ? value * EX.vacuumGem : value, pulled: greedy, speed: 0, age: 0 }
  run.gems.push(gem)
}

const scatter = (run: Run) => (run.rng() - 0.5) * 0.9

/** forkbomb minis: 0 for a real gun bolt (absent), 1 for its minis, 2 for theirs, which stop */
const generation = new WeakMap<Bolt, number>()

/** fork(): a kill by a real gun bolt throws mini bolts out flat in every direction. forkbomb: 4 minis, and they fork once. */
function fork(run: Run, e: Enemy, src: Bolt) {
  const lvl = run.upgrades.fork ?? 0
  const bomb = (run.upgrades.forkbomb ?? 0) > 0
  const gen = generation.get(src) ?? 0
  if (bomb ? gen >= 2 : lvl === 0 || src.mini) return
  const n = bomb ? 4 : 1 + lvl
  const base = run.rng() * Math.PI * 2
  const at = { x: e.x, y: Math.max(heightAt(e.x, e.z) + 0.5, e.y), z: e.z }
  for (let i = 0; i < n; i++) {
    const a = base + (i * Math.PI * 2) / n
    const mini = spawnBolt(run, at, Math.sin(a) * 38, 0, Math.cos(a) * 38, {
      mini: true, life: 0.7, dmg: run.stats.damage * 0.5 * ocMult(run, 'fork'), pierce: 0, bounces: 0, radius: 0.15, hits: [e.id],
    })
    if (bomb) generation.set(mini, gen + 1)
  }
}

/** The win: every other enemy bursts into gems, the arena is ours */
function bossDown(run: Run, boss: Enemy) {
  run.bossStage = 3
  run.shots.length = 0
  run.events.push({ type: 'boss', phase: 'dead' })
  for (const o of run.enemies) {
    if (o.dead || o === boss) continue
    o.dead = true
    run.kills++
    run.events.push({ type: 'kill', x: o.x, y: o.y, z: o.z, kind: o.kind, elite: o.elite })
    dropGem(run, 'xp', o.x, o.z, SPEC[o.kind].xp)
  }
  for (let i = 0; i < 30; i++) dropGem(run, 'xp', boss.x + scatter(run) * 6, boss.z + scatter(run) * 6, 3)
}

function drops(run: Run, e: Enemy) {
  run.gold += Math.round(goldFor(e.kind, e.elite, run.t) * (hasExploit(run, 'hoard') ? EX.hoardGold : 1) * (1 + 0.06 * (runPerks.get(run)?.bounty ?? 0)))
  const x = e.x + scatter(run)
  const z = e.z + scatter(run)
  if (e.elite) {
    dropGem(run, 'chest', x, z, 0)
    // Mining rig: more chests, fanned out so each can be told apart
    if (hasExploit(run, 'hoard')) for (let i = 1; i < EX.hoardChests; i++) dropGem(run, 'chest', x + i * 1.2, z + i * 0.8, 0)
    dropGem(run, 'xp', x, z, SPEC[e.kind].xp * 3)
  } else {
    dropGem(run, 'xp', x, z, SPEC[e.kind].xp)
  }
  if (run.rng() < 1 / 150) dropGem(run, 'heart', x + 0.6, z, 30)
  if (run.rng() < 1 / 400) dropGem(run, 'magnet', x - 0.6, z, 0)
}

export function killEnemy(run: Run, e: Enemy, src?: Bolt) {
  e.dead = true
  run.kills++
  // the last bolt's knockback is still on the enemy: its direction is the way the gibs fly
  const push = Math.hypot(e.kx, e.kz)
  run.events.push({ type: 'kill', x: e.x, y: e.y, z: e.z, kind: e.kind, elite: e.elite, dx: push > 0.1 ? e.kx / push : 0, dz: push > 0.1 ? e.kz / push : 0 })
  if (e.kind === 'boss') return bossDown(run, e)
  drops(run, e)
  onKillExploits(run, e)
  if (e.kind === 'leak') {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + run.rng()
      run.enemies.push(makeEnemy(run, 'bug', e.x + Math.sin(a) * 0.8, e.z + Math.cos(a) * 0.8))
    }
  }
  if (src) fork(run, e, src)
}

/** Takes health off an enemy, reports the hit at (x, y, z) and kills it at 0 */
export function hurtEnemy(run: Run, e: Enemy, dmg: number, crit: boolean, at: { x: number; y: number; z: number }, source: DamageSource, src?: Bolt) {
  if (e.dead) return
  run.damage[source] = (run.damage[source] ?? 0) + Math.min(dmg, Math.max(0, e.hp))
  e.hp -= dmg
  e.flash = 1
  run.events.push({ type: 'hit', x: at.x, y: at.y, z: at.z, dmg, crit })
  if (e.hp <= 0) killEnemy(run, e, src)
}

/** Shoves an enemy along (dx, dz), unit length; heavy ones barely move */
export function knock(e: Enemy, dx: number, dz: number, strength: number) {
  const s = strength * (isHeavy(e.kind) ? 0.2 : 1)
  e.kx += dx * s
  e.kz += dz * s
}
