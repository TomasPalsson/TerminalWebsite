import { hurtCrate } from './simCrates'
import { near } from './simGrid'
import { heightAt } from './terrain'

/** Metres a bolt may dip into the ground before the hill stops it */
const GRAZE = 0.6
import { hurtEnemy, knock, spawnBolt } from './simKill'
import { EX } from './exploits'
import { isZeroDay, tagZeroDay } from './simExploits'
import { ARENA, type Bolt, type DamageSource, type Enemy, type PlayerInput, type Run } from './types'

const CAND: Enemy[] = []
const BLAST: Enemy[] = []
const JITTER = 0.025

/** Gap between neighbouring bolts at the muzzle, and how much wider than the stat the fan opens, so a volley reads as separate bolts */
const BOLT_GAP = 0.32
const FAN = 1.7

/** Fires one volley: stats.bolts bolts fanned about the aim, side by side at the muzzle (the middle one is dead on) */
export function fireGun(run: Run, input: PlayerInput) {
  const s = run.stats
  const { dir, muzzle } = input
  for (let i = 0; i < s.bolts; i++) {
    const k = i - (s.bolts - 1) / 2
    const a = k * s.spread * FAN
    const c = Math.cos(a)
    const sn = Math.sin(a)
    let x = dir.x * c + dir.z * sn + (run.rng() - 0.5) * 2 * JITTER
    let y = dir.y + (run.rng() - 0.5) * 2 * JITTER
    let z = -dir.x * sn + dir.z * c + (run.rng() - 0.5) * 2 * JITTER
    const len = Math.hypot(x, y, z) || 1
    x = (x / len) * s.boltSpeed
    y = (y / len) * s.boltSpeed
    z = (z / len) * s.boltSpeed
    // sideways on the horizontal plane, perpendicular to the aim
    const side = Math.hypot(dir.x, dir.z) || 1
    const o = k * BOLT_GAP
    tagZeroDay(run, spawnBolt(run, { x: muzzle.x + (dir.z / side) * o, y: muzzle.y, z: muzzle.z - (dir.x / side) * o }, x, y, z))
  }
  run.events.push({ type: 'shoot', x: muzzle.x, y: muzzle.y, z: muzzle.z })
}

/** Bends the bolt towards the nearest enemy in a 60 degree cone ahead, at most `homing` rad/s */
function steer(run: Run, b: Bolt, dt: number) {
  const speed = Math.hypot(b.vx, b.vy, b.vz)
  const ux = b.vx / speed
  const uy = b.vy / speed
  const uz = b.vz / speed
  let best: Enemy | null = null
  let bestD = Infinity
  for (const e of near(b.x, b.z, 14, CAND)) {
    if (b.hits.includes(e.id)) continue
    const dx = e.x - b.x
    const dy = e.y - b.y
    const dz = e.z - b.z
    const d = Math.hypot(dx, dy, dz) || 0.001
    if (d > 14 || d >= bestD || (dx * ux + dy * uy + dz * uz) / d < 0.5) continue
    best = e
    bestD = d
  }
  if (!best) return
  const dot = Math.min(1, ((best.x - b.x) * ux + (best.y - b.y) * uy + (best.z - b.z) * uz) / bestD)
  const f = Math.min(1, (run.stats.homing * dt) / Math.max(Math.acos(dot), 0.001))
  let nx = ux + ((best.x - b.x) / bestD - ux) * f
  let ny = uy + ((best.y - b.y) / bestD - uy) * f
  let nz = uz + ((best.z - b.z) / bestD - uz) * f
  const n = Math.hypot(nx, ny, nz) || 1
  nx = (nx / n) * speed
  ny = (ny / n) * speed
  nz = (nz / n) * speed
  b.vx = nx
  b.vy = ny
  b.vz = nz
}

/** Param 0..1 along the segment where it passes closest to a ball at (x, y, z) of radius r, or -1 if it misses */
function passAt(b: Bolt, dt: number, x: number, y: number, z: number, r: number): number {
  const sx = b.vx * dt
  const sy = b.vy * dt
  const sz = b.vz * dt
  const len2 = sx * sx + sy * sy + sz * sz || 1e-9
  const t = Math.min(1, Math.max(0, ((x - b.x) * sx + (y - b.y) * sy + (z - b.z) * sz) / len2))
  const reach = b.radius + r
  const dx = b.x + sx * t - x
  const dy = b.y + sy * t - y
  const dz = b.z + sz * t - z
  return dx * dx + dy * dy + dz * dz <= reach * reach ? t : -1
}

/** Crates soak bolts like small enemies. True when the bolt is spent on one. */
function hitCrates(run: Run, b: Bolt, dt: number): boolean {
  for (let i = run.crates.length - 1; i >= 0; i--) {
    const c = run.crates[i]
    if (b.hits.includes(c.id) || passAt(b, dt, c.x, 0.5, c.z, 0.6) < 0) continue
    b.hits.push(c.id)
    run.events.push({ type: 'hit', x: c.x, y: 0.5, z: c.z, dmg: b.dmg, crit: false })
    hurtCrate(run, c, b.dmg)
    if (b.pierce > 0) b.pierce--
    else return true
  }
  return false
}

/** A locker's shield: a bolt coming in within 60 degrees of where it faces does a fifth */
function shield(e: Enemy, b: Bolt): number {
  if (e.kind !== 'locker') return 1
  const speed = Math.hypot(b.vx, b.vz) || 1
  return (-b.vx * Math.sin(e.yaw) - b.vz * Math.cos(e.yaw)) / speed > 0.5 ? 0.2 : 1
}

function explode(run: Run, at: { x: number; y: number; z: number }, hitDmg: number, skip: Enemy, source: DamageSource, radius = run.stats.explodeRadius, share = run.stats.explodeShare) {
  run.events.push({ type: 'explode', x: at.x, y: at.y, z: at.z, radius })
  for (const o of near(at.x, at.z, radius + 3, BLAST)) {
    if (o === skip) continue
    const d = Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z)
    if (d > radius + o.r) continue
    hurtEnemy(run, o, hitDmg * share, false, o, source)
  }
}

/** Ricochet: re-aims the bolt at the nearest other enemy within 8 m. False if there is none. */
function bounce(b: Bolt): boolean {
  const speed = Math.hypot(b.vx, b.vy, b.vz)
  let best: Enemy | null = null
  let bestD = 8
  for (const e of near(b.x, b.z, 8, CAND)) {
    if (b.hits.includes(e.id)) continue
    const d = Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z)
    if (d < bestD) {
      best = e
      bestD = d
    }
  }
  if (!best) return false
  b.vx = ((best.x - b.x) / bestD) * speed
  b.vy = ((best.y - b.y) / bestD) * speed
  b.vz = ((best.z - b.z) / bestD) * speed
  b.bounces--
  return true
}

/** Lands the bolt on an enemy. Returns 'go' to keep flying along the same segment, 'turn' after a ricochet, 'end' if spent. */
function land(run: Run, b: Bolt, e: Enemy, at: { x: number; y: number; z: number }): 'go' | 'turn' | 'end' {
  const s = run.stats
  const big = isZeroDay(b)
  const crit = big || run.rng() < s.crit
  const dmg = b.dmg * (big ? EX.zerodayMult : crit ? s.critMult : 1) * shield(e, b)
  b.hits.push(e.id)
  const speed = Math.hypot(b.vx, b.vz) || 1
  knock(e, b.vx / speed, b.vz / speed, 2.5)
  const source = b.mini ? 'fork' : 'gun'
  hurtEnemy(run, e, dmg, crit, at, source, b)
  // Bursts come from the Segfault upgrade, so they show up as its own row on the results screen
  if (s.explodeRadius > 0) explode(run, at, dmg, e, 'segfault')
  if (big) explode(run, at, dmg, e, 'exploit', EX.zerodayBlast, 0.5)
  if (b.pierce > 0) {
    b.pierce--
    return 'go'
  }
  if (b.bounces > 0) {
    b.x = at.x
    b.y = at.y
    b.z = at.z
    return bounce(b) ? 'turn' : 'end'
  }
  return 'end'
}

const HIT_AT = { x: 0, y: 0, z: 0 }

/** Moves one bolt and resolves its hits, earliest along the way first. False when the bolt is finished. */
function stepBolt(run: Run, b: Bolt, dt: number): boolean {
  b.life -= dt
  if (b.life <= 0) return false
  if (run.stats.homing > 0 && !b.mini) steer(run, b, dt)
  if (run.crates.length > 0 && hitCrates(run, b, dt)) return false
  const len = Math.hypot(b.vx, b.vy, b.vz) * dt
  near(b.x + (b.vx * dt) / 2, b.z + (b.vz * dt) / 2, len / 2 + 3.4 + b.radius, CAND)
  for (let guard = 0; guard < 10; guard++) {
    let first: Enemy | null = null
    let firstT = 2
    for (const e of CAND) {
      if (e.dead || b.hits.includes(e.id)) continue
      const t = passAt(b, dt, e.x, e.y, e.z, e.r)
      if (t >= 0 && t < firstT) {
        first = e
        firstT = t
      }
    }
    if (!first) break
    HIT_AT.x = b.x + b.vx * dt * firstT
    HIT_AT.y = b.y + b.vy * dt * firstT
    HIT_AT.z = b.z + b.vz * dt * firstT
    const result = land(run, b, first, HIT_AT)
    if (result === 'end') return false
    if (result === 'turn') return true
  }
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.z += b.vz * dt
  // A bolt skims over a crest instead of dying on it: only one well into the hill is stopped
  return b.y >= heightAt(b.x, b.z) - GRAZE && b.x * b.x + b.z * b.z <= ARENA.radius * ARENA.radius
}

export function stepBolts(run: Run, dt: number) {
  const n = run.bolts.length
  let w = 0
  for (let i = 0; i < n; i++) {
    const b = run.bolts[i]
    if (stepBolt(run, b, dt)) run.bolts[w++] = b
  }
  // bolts spawned this step (fork) sit after n: keep them
  for (let i = n; i < run.bolts.length; i++) run.bolts[w++] = run.bolts[i]
  run.bolts.length = w
}
