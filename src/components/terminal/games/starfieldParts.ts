import { INK, disc, rect, sprite, text } from './draw'
import { FIELD, TICK } from './game'

/** Play starts below the score strip */
export const TOP = 14
export const BOSS_EVERY = 4
const BOSS_Y = 46
const ENTER = 2

export type Path = 'sine' | 'arc' | 'dive'
export type Enemy = {
  path: Path
  x: number
  y: number
  /** Seconds since it entered; negative while it waits off screen */
  t: number
  ox: number
  dir: number
  hp: number
  flash: number
  shoot: number
  /** Seconds between shots, 0 for never */
  every: number
  carrier: boolean
  /** Where a diver locked on, -1 until it has */
  aim: number
  worth: number
}
export type Shot = { x: number; y: number; vx: number; vy: number; spent: boolean }
export type Pickup = { x: number; y: number }
export type BossPattern = 'fan' | 'ring' | 'wall'
export type Boss = {
  x: number
  y: number
  hp: number
  maxHp: number
  t: number
  phase: number
  warn: number
  volleys: number
  cd: number
  index: number
  pattern: BossPattern
  spin: number
  flash: number
  tier: number
}

export const isBossWave = (wave: number) => wave > 0 && wave % BOSS_EVERY === 0

export function makeEnemy(path: Path, over: Partial<Enemy> = {}): Enemy {
  return { path, x: 160, y: -12, t: 0, ox: 160, dir: 1, hp: 1, flash: 0, shoot: 2, every: 0, carrier: false, aim: -1, worth: 10, ...over }
}

/** Every enemy of a wave, each waiting off screen for its turn, so there is no spawn queue to keep */
export function buildWave(wave: number, random: () => number): Enemy[] {
  const k = wave - Math.floor(wave / BOSS_EVERY) - 1
  const variant = k % 4
  const count = Math.min(6 + Math.floor(k / 2), 10)
  const hp = 1 + Math.floor(k / 5)
  // The first wave never shoots: two seconds to learn the controls
  const every = wave < 2 ? 0 : Math.max(2.2, 4.4 - k * 0.25)
  const out: Enemy[] = []
  for (let i = 0; i < count; i++) {
    const base = { hp, every, shoot: 0.8 + random() * every, carrier: i === Math.floor(count / 2) }
    if (variant === 0) out.push(makeEnemy('sine', { ...base, ox: 110 + (k % 2) * 100, t: -(1.2 + i * 0.36) }))
    else if (variant === 1) out.push(makeEnemy('arc', { ...base, dir: k % 2 ? -1 : 1, t: -(1.3 + i * 0.32), worth: 20 }))
    else if (variant === 2) out.push(makeEnemy('sine', { ...base, ox: i % 2 ? 240 : 80, dir: i % 2 ? -1 : 1, t: -(1.3 + Math.floor(i / 2) * 0.6) }))
    else out.push(makeEnemy('dive', { ...base, hp: hp + 1, every: 0, ox: 30 + (i + 0.5) * (260 / count), t: -(1.2 + i * 0.25), worth: 30 }))
  }
  return out
}

const DIVE_HOLD = 1.7

/** Places an enemy for its age; divers hold still, flash, then lunge at where the player was */
export function moveEnemy(e: Enemy, playerX: number) {
  const t = e.t
  if (e.path === 'sine') {
    e.x = e.ox + e.dir * 42 * Math.sin(t * 2.1)
    e.y = -12 + 64 * t
  } else if (e.path === 'arc') {
    e.x = e.dir > 0 ? -14 + 85 * t : FIELD.w + 14 - 85 * t
    e.y = 26 + 62 * (1 - Math.cos(t * 0.85))
  } else if (t < 0.9) {
    e.x = e.ox
    e.y = -12 + 50 * t
  } else if (t < DIVE_HOLD) {
    e.x = e.ox
    e.y = 33
  } else {
    if (e.aim < 0) e.aim = playerX
    const d = t - DIVE_HOLD
    e.x = e.ox + (e.aim - e.ox) * Math.min(1, d / 1.4)
    e.y = 33 + 40 * d + 150 * d * d
  }
}

export const isTelegraphing = (e: Enemy) => e.path === 'dive' && e.t > 1.2 && e.t < DIVE_HOLD
export const offScreen = (e: Enemy) => e.t > 0.5 && (e.y > FIELD.h + 16 || e.x < -30 || e.x > FIELD.w + 30)

/** Compacts a list in place, so a busy frame allocates nothing */
export function keep<T>(list: T[], alive: (item: T) => boolean) {
  let n = 0
  for (const item of list) if (alive(item)) list[n++] = item
  list.length = n
}

export const SHOT_SPEED = 300
const SHOTS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0]],
  [[-4, 0], [4, 0]],
  [[0, 0], [-6, -28], [6, 28]],
  [[0, 0], [-5, -18], [5, 18], [-10, -55], [10, 55]],
]
const DELAYS = [0.2, 0.19, 0.18, 0.17]
export const MAX_WEAPON = SHOTS.length
export const fireDelay = (level: number) => DELAYS[Math.min(level, MAX_WEAPON) - 1]

export function playerShots(level: number, x: number, y: number, out: Shot[]) {
  SHOTS[Math.min(level, MAX_WEAPON) - 1].forEach(([dx, vx]) => out.push({ x: x + dx, y, vx, vy: -SHOT_SPEED, spent: false }))
}

const MAX_FOES = 90

export function aimed(out: Shot[], x: number, y: number, angle: number, speed: number) {
  if (out.length < MAX_FOES) out.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, spent: false })
}

export function makeBoss(wave: number): Boss {
  const tier = Math.floor(wave / BOSS_EVERY)
  const maxHp = 42 + tier * 18
  return { x: FIELD.w / 2, y: -30, hp: maxHp, maxHp, t: 0, phase: 0, warn: 0, volleys: 0, cd: 0.5, index: 0, pattern: 'fan', spin: 0, flash: 0, tier }
}

export const PATTERNS: Record<BossPattern, { volleys: number; gap: number; tint: string }> = {
  fan: { volleys: 3, gap: 0.55, tint: INK.orange },
  ring: { volleys: 2, gap: 0.85, tint: INK.purple },
  wall: { volleys: 3, gap: 0.8, tint: INK.blue },
}
const ORDER: readonly BossPattern[] = ['fan', 'ring', 'wall', 'fan', 'wall', 'ring']

export const bossEntering = (b: Boss) => b.t < ENTER

/** Moves the boss and runs its attack clock: calm, a coloured warning, then volleys */
export function stepBoss(b: Boss, volley: (b: Boss) => void) {
  b.t += TICK
  b.flash = Math.max(0, b.flash - TICK)
  const rage = b.hp < b.maxHp * 0.4 ? 1.35 : 1
  if (b.t < ENTER) {
    b.y = -30 + (BOSS_Y + 30) * (b.t / ENTER)
    return
  }
  b.y = BOSS_Y + 2 * Math.sin(b.t * 3)
  b.phase += TICK * 0.65 * rage
  b.x = FIELD.w / 2 + 95 * Math.sin(b.phase)
  if (b.warn > 0) {
    b.warn -= TICK
    if (b.warn <= 0) fireVolley(b, volley, rage)
    return
  }
  b.cd -= TICK
  if (b.cd > 0) return
  if (b.volleys > 0) return fireVolley(b, volley, rage)
  b.pattern = ORDER[b.index++ % ORDER.length]
  b.volleys = PATTERNS[b.pattern].volleys
  b.warn = 0.55 / rage
}

function fireVolley(b: Boss, volley: (b: Boss) => void, rage: number) {
  volley(b)
  b.volleys -= 1
  b.cd = (b.volleys > 0 ? PATTERNS[b.pattern].gap : 1.2) / rage
}

/** One burst of the boss's current pattern */
export function bossVolley(b: Boss, out: Shot[], px: number, py: number, random: () => number) {
  const speed = Math.min(95, 56 + b.tier * 5)
  if (b.pattern === 'fan') {
    const count = Math.min(5 + b.tier * 2, 9)
    const base = Math.atan2(py - (b.y + 14), px - b.x)
    for (let i = 0; i < count; i++) aimed(out, b.x, b.y + 14, base + (i - (count - 1) / 2) * (1 / (count - 1)), speed)
  } else if (b.pattern === 'ring') {
    const count = Math.min(10 + b.tier * 2, 18)
    for (let i = 0; i < count; i++) aimed(out, b.x, b.y + 10, b.spin + (i / count) * Math.PI * 2, speed * 0.75)
    b.spin += 0.35
  } else {
    // A wall of bullets with one wide gap to slip through
    const gap = Math.floor(random() * 10)
    for (let i = 0; i < 12; i++) if (i !== gap && i !== gap + 1) aimed(out, 12 + i * 26.5, b.y + 16, Math.PI / 2, speed * 0.8)
  }
}

type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }

/** A fixed pool of particles, reused round and round */
export class Sparks {
  private pool: Spark[] = Array.from({ length: 200 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '', size: 2 }))
  private next = 0

  constructor(private random: () => number) {}

  burst(x: number, y: number, count: number, colors: readonly string[], speed: number, size = 2) {
    for (let i = 0; i < count; i++) {
      const s = this.pool[this.next]
      this.next = (this.next + 1) % this.pool.length
      const angle = this.random() * Math.PI * 2
      const v = speed * (0.25 + this.random() * 0.75)
      s.x = x
      s.y = y
      s.vx = Math.cos(angle) * v
      s.vy = Math.sin(angle) * v
      s.max = s.life = 0.3 + this.random() * 0.5
      s.color = colors[i % colors.length]
      s.size = size
    }
  }

  step() {
    this.pool.forEach((s) => {
      if (s.life <= 0) return
      s.life -= TICK
      s.x += s.vx * TICK
      s.y += s.vy * TICK
      s.vx *= 0.97
      s.vy *= 0.97
    })
  }

  draw(ctx: CanvasRenderingContext2D) {
    this.pool.forEach((s) => {
      if (s.life > 0) rect(ctx, s.x, s.y, s.size * (0.4 + (s.life / s.max) * 0.6), s.size * (0.4 + (s.life / s.max) * 0.6), s.color)
    })
  }
}

/** x, y, layer for each star */
export function makeStars(random: () => number) {
  const stars = new Float32Array(60 * 3)
  for (let i = 0; i < 60; i++) {
    stars[i * 3] = Math.floor(random() * FIELD.w)
    stars[i * 3 + 1] = Math.floor(random() * FIELD.h)
    stars[i * 3 + 2] = i % 3
  }
  return stars
}

const STAR_SPEED = [10, 26, 55]
const STAR_COLOR = [INK.slate, INK.grey, INK.white]

export function scrollStars(stars: Float32Array) {
  for (let i = 0; i < stars.length; i += 3) {
    stars[i + 1] += STAR_SPEED[stars[i + 2]] * TICK
    if (stars[i + 1] >= FIELD.h) stars[i + 1] -= FIELD.h
  }
}

export function drawStars(ctx: CanvasRenderingContext2D, stars: Float32Array) {
  for (let i = 0; i < stars.length; i += 3) rect(ctx, stars[i], Math.floor(stars[i + 1]), 1 + (stars[i + 2] === 2 ? 1 : 0), 1 + stars[i + 2] * 0.5, STAR_COLOR[stars[i + 2]])
}

const SHIP = ['...W...', '..WBW..', '..WBW..', '.WWBWW.', 'WWWWWWW', 'WW.W.WW', 'R.....R']
const SHIP_COLORS = { W: INK.white, B: INK.blue, R: INK.red }
const DRONE = ['M.....M', 'MM.M.MM', 'MMMMMMM', 'MMWMWMM', '.MMMMM.', '..M.M..']
const DIVER = ['M.....M', 'MM...MM', 'MMMMMMM', '.MWMWM.', '..MMM..', '..MMM..', '...M...']
const BOSS = [
  '....MMMMMMMMMM....',
  '..MMMMMMMMMMMMMM..',
  '.MMMWWMMMMMMWWMMM.',
  'MMMMWRMMMMMMRWMMMM',
  'MMMMMMMMMMMMMMMMMM',
  'MM.MMMMDDDDMMMM.MM',
  'M..MM.MMMMMM.MM..M',
  '...M..M....M..M...',
]
const ENEMY_COLOR: Record<Path, string> = { sine: INK.purple, arc: INK.orange, dive: INK.red }

export function drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number, bank: number, recoil: number, time: number) {
  ctx.save()
  ctx.translate(x, y)
  // Squash into a turn, stretch on each shot
  ctx.scale(1 - Math.abs(bank) * 0.2 - recoil * 0.06, 1 + recoil * 0.12)
  rect(ctx, -2, 7, 4, 3 + (Math.floor(time * 30) % 2) * 3, INK.orange)
  sprite(ctx, SHIP, SHIP_COLORS, -7, -7, 2)
  ctx.restore()
}

export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number) {
  const white = e.flash > 0 || (isTelegraphing(e) && Math.floor(time * 16) % 2 === 0)
  const color = white ? INK.white : e.carrier ? INK.yellow : ENEMY_COLOR[e.path]
  ctx.save()
  ctx.translate(e.x, e.y)
  ctx.scale(1, 1 + 0.07 * Math.sin(e.t * 12))
  const diver = e.path === 'dive'
  sprite(ctx, diver ? DIVER : DRONE, { M: color, W: INK.white }, -7, diver ? -7 : -6, 2)
  if (e.carrier && Math.floor(time * 6) % 2 === 0) {
    ctx.strokeStyle = INK.white
    ctx.lineWidth = 1
    ctx.strokeRect(-9.5, -8.5, 19, 17)
  }
  ctx.restore()
}

export function drawBoss(ctx: CanvasRenderingContext2D, b: Boss, time: number) {
  const warning = b.warn > 0
  const blink = Math.floor(time * 14) % 2 === 0
  const color = b.flash > 0 ? INK.white : warning && blink ? PATTERNS[b.pattern].tint : b.hp < b.maxHp * 0.4 ? INK.orange : INK.red
  ctx.save()
  ctx.translate(b.x, b.y)
  sprite(ctx, BOSS, { M: color, W: INK.white, R: INK.red, D: INK.black }, -27, -12, 3)
  ctx.restore()
  if (warning) text(ctx, '!', b.x, b.y + 26, PATTERNS[b.pattern].tint, 12)
}

export function drawFoes(ctx: CanvasRenderingContext2D, foes: readonly Shot[]) {
  foes.forEach((f) => {
    disc(ctx, f.x, f.y, 3.6, INK.pink)
    disc(ctx, f.x, f.y, 1.4, INK.white)
  })
}

export function drawPickups(ctx: CanvasRenderingContext2D, pickups: readonly Pickup[], time: number) {
  pickups.forEach((p) => {
    const bob = Math.sin(time * 6) * 1.5
    rect(ctx, p.x - 6, p.y - 6 + bob, 12, 12, INK.green)
    rect(ctx, p.x - 4, p.y - 4 + bob, 8, 8, INK.black)
    text(ctx, 'P', p.x, p.y + bob + 0.5, INK.green, 9)
  })
}

export function drawHud(ctx: CanvasRenderingContext2D, score: number, lives: number, wave: number, boss: Boss | null) {
  rect(ctx, 0, 0, FIELD.w, 12, INK.black)
  rect(ctx, 0, 12, FIELD.w, 1, INK.slate)
  text(ctx, String(score).padStart(5, '0'), 6, 6.5, INK.green, 10, 'left')
  if (boss) {
    rect(ctx, 108, 3, 104, 7, INK.slate)
    rect(ctx, 109, 4, 102 * Math.max(0, boss.hp / boss.maxHp), 5, INK.red)
  } else {
    text(ctx, `WAVE ${wave}`, FIELD.w / 2, 6.5, INK.grey, 10)
  }
  for (let i = 0; i < lives; i++) sprite(ctx, SHIP, SHIP_COLORS, FIELD.w - 10 - (i + 1) * 10, 3, 1)
}

export function drawIcon(ctx: CanvasRenderingContext2D) {
  ;[[3, 3], [24, 2], [45, 13], [4, 27], [43, 31]].forEach(([x, y]) => rect(ctx, x, y, 1, 1, INK.white))
  sprite(ctx, DRONE, { M: INK.purple, W: INK.white }, 5, 3, 2)
  sprite(ctx, DRONE, { M: INK.orange, W: INK.white }, 29, 3, 2)
  rect(ctx, 23, 8, 2, 5, INK.green)
  rect(ctx, 23, 16, 2, 4, INK.green)
  sprite(ctx, SHIP, SHIP_COLORS, 17, 21, 2)
}
