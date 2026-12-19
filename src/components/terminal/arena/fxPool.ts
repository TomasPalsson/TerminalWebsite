import type { ArenaEvent, EnemyKind, Vec3 } from './types'
import { heightAt } from './terrain'
import { CYAN, GOLD, GREEN, KIND_PALETTE, RED, WHITE, streakTint, type Rgb } from './fxPalette'

/**
 * Everything that bursts, in fixed pools: events write into them (from anywhere, even before the renderer is
 * mounted), Effects steps and draws them. Plain numbers only, so it runs and tests without three.js.
 */

export type FxCtx = { combo?: number; streak?: number }

export const SHARD_CAP = 1600
export const BLAST_CAP = 48
export const ZAP_CAP = 8
export const ZAP_POINTS = 12
const GRAVITY = 14

const SHARDS_OF: Record<EnemyKind, number> = { bug: 10, virus: 14, leak: 18, daemon: 24, worm: 8, spammer: 14, locker: 26, boss: 300 }

/** Flying fragments: positions, velocities, lifetime and a colour each */
export const shards = {
  head: 0,
  pos: new Float32Array(SHARD_CAP * 3),
  vel: new Float32Array(SHARD_CAP * 3),
  life: new Float32Array(SHARD_CAP),
  max: new Float32Array(SHARD_CAP),
  size: new Float32Array(SHARD_CAP),
  spin: new Float32Array(SHARD_CAP),
  color: new Float32Array(SHARD_CAP * 3),
}

/** An expanding thing at a place: a floor ring, a sphere, a column. `r` is how big it ends up */
export type Blast = { life: number; max: number; x: number; y: number; z: number; r: number; color: Rgb }
const blasts = () => ({ head: 0, items: Array.from({ length: BLAST_CAP }, (): Blast => ({ life: 0, max: 1, x: 0, y: 0, z: 0, r: 1, color: [1, 1, 1] })) })
export const rings = blasts()
export const spheres = blasts()
/** Boiling fireballs: drawn with a noise shader instead of a plain glow */
export const fires = blasts()
/** Columns of light around the pilot; x and z are ignored, they follow the player */
export const beams = blasts()

const POOLS = [rings, spheres, fires, beams]

/** Lightning: the points it passes through, and how long it has left */
export const zaps = {
  head: 0,
  life: new Float32Array(ZAP_CAP),
  count: new Uint8Array(ZAP_CAP),
  pts: new Float32Array(ZAP_CAP * ZAP_POINTS * 3),
}

/** Which way the killing bolt was going: gibs lean that way (unit x/z) */
type Lean = { dx: number; dz: number }

function launch(x: number, y: number, z: number, count: number, color: Rgb, speed: number, size: number, life: number, lean?: Lean) {
  for (let k = 0; k < count; k++) {
    const i = shards.head
    shards.head = (i + 1) % SHARD_CAP
    // A random direction on a sphere, thrown upwards a little
    const u = Math.random() * 2 - 1
    const a = Math.random() * Math.PI * 2
    const s = Math.sqrt(1 - u * u)
    const v = speed * (0.35 + Math.random() * 0.75)
    shards.pos.set([x, y, z], i * 3)
    const push = lean ? speed * 0.7 * Math.random() : 0
    shards.vel.set([s * Math.cos(a) * v + (lean?.dx ?? 0) * push, u * v * 0.6 + speed * 0.3, s * Math.sin(a) * v + (lean?.dz ?? 0) * push], i * 3)
    shards.life[i] = shards.max[i] = life * (0.6 + Math.random() * 0.6)
    shards.size[i] = size * (0.5 + Math.random())
    shards.spin[i] = Math.random() * 6.28
    shards.color.set(color, i * 3)
  }
}

function blast(pool: ReturnType<typeof blasts>, x: number, y: number, z: number, r: number, life: number, color: Rgb) {
  const b = pool.items[pool.head]
  pool.head = (pool.head + 1) % BLAST_CAP
  // floor rings follow the hills
  const ground = pool === rings && y === 0 ? heightAt(x, z) : 0
  Object.assign(b, { life, max: life, x, y: y + ground, z, r, color })
}

function zap(points: Vec3[]) {
  const i = zaps.head
  zaps.head = (i + 1) % ZAP_CAP
  const n = Math.min(points.length, ZAP_POINTS)
  for (let k = 0; k < n; k++) zaps.pts.set([points[k].x, points[k].y, points[k].z], (i * ZAP_POINTS + k) * 3)
  zaps.count[i] = n
  zaps.life[i] = 0.15
}

function kill(e: Extract<ArenaEvent, { type: 'kill' }>, fx: FxCtx) {
  const { x, y, z, kind, elite } = e
  const lean = e.dx || e.dz ? { dx: e.dx ?? 0, dz: e.dz ?? 0 } : undefined
  if (kind === 'boss') return
  const { main, accent } = KIND_PALETTE[kind]
  const combo = fx.combo ?? 1
  const big = combo >= 3 ? 1 + Math.min(combo, 12) * 0.12 : 1
  const n = Math.round(SHARDS_OF[kind] * big)
  const tint = streakTint(fx.streak ?? 0)
  // Layers: body fragments, a hotter accent spray, white sparkles that hang in the air, then flash + floor ring
  launch(x, y, z, elite ? n * 4 : n, elite ? GOLD : main, (elite ? 9 : 6.5) * big, elite ? 0.17 : 0.13, 0.9, lean)
  launch(x, y, z, Math.ceil(n * 0.6), elite ? WHITE : accent, (elite ? 11 : 8) * big, 0.1, 0.7, lean)
  launch(x, y + 0.3, z, 5 + combo, WHITE, 3, 0.06, 1.1)
  blast(spheres, x, y, z, (elite ? 2.0 : 0.6) * big, elite ? 0.25 : 0.12, elite ? GOLD : main)
  blast(rings, x, 0, z, (elite ? 3 : 1.6) * big, elite ? 0.35 : 0.24, elite ? GOLD : tint)
  if (elite) {
    // shockwave: a fast thin ring and a second slower one, plus a fan of chunky gold gibs
    blast(rings, x, 0, z, 9, 0.5, GOLD)
    launch(x, y, z, 24, GOLD, 12, 0.3, 1.3, lean)
  }
  if (combo >= 3) {
    blast(rings, x, 0, z, 3.5 + combo * 0.3, 0.4, accent)
    blast(spheres, x, y, z, 1.6 + combo * 0.1, 0.22, tint)
  }
}

/** Turns a game event into whatever it should look like. Safe to call at any time. */
export function spawnFx(e: ArenaEvent, fx: FxCtx = {}) {
  if (e.type === 'kill') kill(e, fx)
  else if (e.type === 'hit') hit(e)
  else if (e.type === 'explode') {
    blast(fires, e.x, e.y, e.z, e.radius, 0.45, GREEN)
    blast(rings, e.x, 0, e.z, e.radius * 1.5, 0.4, GREEN)
    launch(e.x, e.y, e.z, 18, GREEN, 8, 0.1, 0.6)
  } else if (e.type === 'ping') blast(rings, e.x, 0, e.z, e.radius, 0.35, GREEN)
  else if (e.type === 'zap') zap(e.points)
  else if (e.type === 'levelup') blast(beams, 0, 0, 0, 1.4, 0.8, GREEN)
  else if (e.type === 'chest') blast(beams, 0, 0, 0, 1.0, 1.0, GOLD)
  else if (e.type === 'boss') boss(e.phase)
  else other(e)
}

/** A spark of chips; a crit adds a gold burst and a brief white ring around the spot */
function hit(e: Extract<ArenaEvent, { type: 'hit' }>) {
  launch(e.x, e.y, e.z, e.crit ? 16 : 5, e.crit ? GOLD : WHITE, e.crit ? 8 : 6, e.crit ? 0.09 : 0.07, 0.3)
  if (e.crit) {
    blast(rings, e.x, e.y, e.z, 1.3, 0.26, GOLD)
    blast(spheres, e.x, e.y, e.z, 0.4, 0.08, GOLD)
  }
}

/** The rarer events: purges, surges, evolutions, broken caches, enemy fire */
function other(e: ArenaEvent) {
  if (e.type === 'bomb') {
    // The purge: a huge gold dome, a shock ring ahead of it and a fireball in the middle
    blast(rings, e.x, 0, e.z, 22, 0.8, GOLD)
    blast(spheres, e.x, 0, e.z, 20, 0.7, GOLD)
    blast(fires, e.x, 1, e.z, 7, 0.6, GOLD)
    launch(e.x, 1, e.z, 120, GOLD, 14, 0.14, 1.2)
  } else if (e.type === 'crate') {
    launch(e.x, 0.5, e.z, 40, CYAN, 7, 0.12, 0.9)
    blast(spheres, e.x, 0.5, e.z, 1.6, 0.25, CYAN)
    blast(rings, e.x, 0, e.z, 2.6, 0.3, CYAN)
  } else if (e.type === 'enemyShot') launch(e.x, e.y, e.z, 4, RED, 3, 0.06, 0.25)
  else if (e.type === 'surge') blast(beams, 0, 0, 0, 2.2, 1.0, RED)
  else if (e.type === 'evolve') {
    blast(beams, 0, 0, 0, 2.6, 1.6, GOLD)
    blast(beams, 0, 0, 0, 1.2, 1.2, WHITE)
  } else if (e.type === 'revive') blast(beams, 0, 0, 0, 3, 1.2, GREEN)
}

function boss(phase: 'warn' | 'spawn' | 'charge' | 'dead') {
  if (phase === 'spawn') blast(rings, 0, 0, 0, 30, 1.0, KIND_PALETTE.boss.main)
  else if (phase === 'charge') blast(rings, 0, 0, 0, 14, 0.5, KIND_PALETTE.boss.main)
  else if (phase === 'dead') {
    blast(rings, 0, 0, 0, 70, 1.4, GOLD)
    blast(fires, 0, 3, 0, 14, 0.9, GOLD)
    blast(spheres, 0, 3, 0, 30, 0.8, GOLD)
    launch(0, 3, 0, 600, GOLD, 18, 0.22, 2.2)
  }
}

/** Moves everything on by dt seconds */
export function stepFx(dt: number) {
  const { pos, vel, life, spin } = shards
  for (let i = 0; i < SHARD_CAP; i++) {
    if (life[i] <= 0) continue
    life[i] -= dt
    const j = i * 3
    vel[j + 1] -= GRAVITY * dt
    pos[j] += vel[j] * dt
    pos[j + 1] += vel[j + 1] * dt
    pos[j + 2] += vel[j + 2] * dt
    const floor = pos[j + 1] < 3 ? heightAt(pos[j], pos[j + 2]) + 0.05 : -1
    if (pos[j + 1] < floor) {
      pos[j + 1] = floor
      vel[j] *= 0.6
      vel[j + 1] *= -0.35
      vel[j + 2] *= 0.6
    }
    spin[i] += dt * 9
  }
  for (let p = 0; p < POOLS.length; p++) for (let i = 0; i < BLAST_CAP; i++) POOLS[p].items[i].life -= dt
  for (let i = 0; i < ZAP_CAP; i++) zaps.life[i] -= dt
}
