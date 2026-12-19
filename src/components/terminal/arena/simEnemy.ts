import { V, slowedUntil, spammerVelocity, wormVelocity } from './simKinds'
import { near } from './simGrid'
import { heightAt } from './terrain'
import { ARENA, type Enemy, type EnemyKind, type PlayerInput, type Run } from './types'

export const SPEC: Record<EnemyKind, { hp: number; speed: number; r: number; dmg: number; xp: number }> = {
  bug: { hp: 10, speed: 4.6, r: 0.45, dmg: 6, xp: 1 },
  virus: { hp: 26, speed: 3, r: 0.6, dmg: 9, xp: 2 },
  leak: { hp: 70, speed: 1.6, r: 0.9, dmg: 12, xp: 4 },
  daemon: { hp: 170, speed: 2, r: 1.2, dmg: 22, xp: 9 },
  worm: { hp: 18, speed: 6.2, r: 0.4, dmg: 8, xp: 2 },
  spammer: { hp: 40, speed: 2.4, r: 0.55, dmg: 6, xp: 3 },
  locker: { hp: 120, speed: 1.8, r: 1, dmg: 16, xp: 6 },
  boss: { hp: 6000, speed: 3.2, r: 2.6, dmg: 35, xp: 0 },
}

const CHARGE_SPEED = 13
const HEAVY: ReadonlySet<EnemyKind> = new Set(['daemon', 'boss'])
const NEIGHBOURS: Enemy[] = []
/** Scratch result of ringPoint, so placing an enemy allocates nothing */
export const P = { x: 0, z: 0 }

/** Non-boss health grows with the clock, so the same swarm stays a threat as the build grows */
export const hpScale = (t: number) => 1 + t / 75
/** The boss is sized to the build that meets it: a level-49 build no longer melts it in seconds */
export const bossScale = (level: number) => 1 + 0.12 * level ** 1.5

export const isHeavy = (k: EnemyKind) => HEAVY.has(k)

export function makeEnemy(run: Run, kind: EnemyKind, x: number, z: number, elite = false): Enemy {
  const s = SPEC[kind]
  const hp = s.hp * (kind === 'boss' ? bossScale(run.level) : hpScale(run.t)) * (elite ? 5 : 1)
  const r = s.r * (elite ? 1.35 : 1)
  return {
    id: run.nextId++, kind, elite, x, y: heightAt(x, z) + (kind === 'virus' ? 1.4 : r), z, kx: 0, kz: 0, hp, maxHp: hp, r, speed: s.speed, dmg: s.dmg,
    flash: 0, orbitCd: 0, phase: run.rng() * 6.28, mode: 'walk', modeT: kind === 'spammer' ? 1 + run.rng() * 2 : 4, yaw: 0, dead: false,
  }
}

/** A point `dist` m from (cx, cz) at `angle`, pulled back inside the wall, written to P */
export function ringPoint(cx: number, cz: number, angle: number, dist: number) {
  P.x = cx + Math.sin(angle) * dist
  P.z = cz + Math.cos(angle) * dist
  const d = Math.hypot(P.x, P.z)
  const max = ARENA.radius - 1
  if (d > max) {
    P.x *= max / d
    P.z *= max / d
  }
}

/** The boss's cycle: walk 4 s, wind up 0.8 s, charge 1.1 s along the heading locked at the start. Returns its speed. */
function bossDrive(run: Run, e: Enemy, dt: number, toYaw: number): number {
  e.modeT -= dt
  if (e.mode === 'walk') {
    if (e.modeT <= 0) Object.assign(e, { mode: 'windup', modeT: 0.8 })
    e.yaw = toYaw
    return e.speed
  }
  if (e.mode === 'windup') {
    e.yaw = toYaw
    if (e.modeT <= 0) {
      Object.assign(e, { mode: 'charge', modeT: 1.1 })
      run.events.push({ type: 'boss', phase: 'charge' })
    }
    return 0
  }
  if (e.modeT <= 0) Object.assign(e, { mode: 'walk', modeT: 4 })
  return CHARGE_SPEED
}

function advance(run: Run, e: Enemy, dt: number, px: number, pz: number) {
  const dx = px - e.x
  const dz = pz - e.z
  const d = Math.hypot(dx, dz) || 1
  const toYaw = Math.atan2(dx, dz)
  let speed = e.speed
  if (e.kind === 'boss') speed = bossDrive(run, e, dt, toYaw)
  else e.yaw = toYaw
  if ((slowedUntil.get(e) ?? 0) > run.t) speed *= 0.6
  const heading = e.kind === 'boss' && e.mode === 'charge' ? e.yaw : toYaw
  V.x = Math.sin(heading) * speed
  V.z = Math.cos(heading) * speed
  if (e.kind === 'bug') {
    const weave = Math.sin(e.phase * 4) * 0.7 * speed
    V.x += (dz / d) * weave
    V.z -= (dx / d) * weave
  } else if (e.kind === 'worm') wormVelocity(e, speed, px, pz)
  else if (e.kind === 'spammer') spammerVelocity(run, e, dt, speed, px, pz)
  e.x += (V.x + e.kx) * dt
  e.z += (V.z + e.kz) * dt
  const decay = Math.exp(-6 * dt)
  e.kx *= decay
  e.kz *= decay
  const rr = Math.hypot(e.x, e.z)
  const max = ARENA.radius - 0.3
  if (rr > max) {
    e.x *= max / rr
    e.z *= max / rr
  }
  // Stand on the ground; a virus floats above it
  e.y = heightAt(e.x, e.z) + (e.kind === 'virus' ? 1.4 + Math.sin(e.phase * 2) * 0.25 : e.r)
}

/** Walks every enemy towards the player; ones left far behind jump to the ring ahead of the aim */
export function moveEnemies(run: Run, dt: number, input: PlayerInput) {
  const aim = Math.atan2(input.dir.x, input.dir.z)
  for (const e of run.enemies) {
    if (e.dead) continue
    if (e.kind !== 'boss' && Math.hypot(e.x - input.x, e.z - input.z) > 50) {
      ringPoint(input.x, input.z, aim + (run.rng() - 0.5) * 1.8, 26 + run.rng() * 8)
      e.x = P.x
      e.z = P.z
    }
    e.phase += dt
    e.flash = Math.max(0, e.flash - dt / 0.12)
    e.orbitCd = Math.max(0, e.orbitCd - dt)
    advance(run, e, dt, input.x, input.z)
  }
}

/** Pushes overlapping neighbours apart; the boss and daemons give way less than small things */
export function separate(run: Run, dt: number) {
  const k = Math.min(1, dt * 12)
  for (const a of run.enemies) {
    if (a.dead) continue
    near(a.x, a.z, a.r + 1.2, NEIGHBOURS)
    for (const b of NEIGHBOURS) {
      if (b.id <= a.id) continue
      const dx = b.x - a.x
      const dz = b.z - a.z
      const d = Math.hypot(dx, dz) || 0.001
      const overlap = (a.r + b.r) * 0.9 - d
      if (overlap <= 0) continue
      const ma = isHeavy(a.kind) ? 3 : 1
      const mb = isHeavy(b.kind) ? 3 : 1
      const push = overlap * 0.5 * k
      const sa = (mb / (ma + mb)) * 2
      const sb = (ma / (ma + mb)) * 2
      a.x -= (dx / d) * push * sa
      a.z -= (dz / d) * push * sa
      b.x += (dx / d) * push * sb
      b.z += (dz / d) * push * sb
    }
  }
}
