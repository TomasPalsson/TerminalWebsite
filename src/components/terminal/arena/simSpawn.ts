import { P, makeEnemy, ringPoint } from './simEnemy'
import { leaders } from './simKinds'
import { ARENA, type Enemy, type EnemyKind, type PlayerInput, type Run } from './types'

const CAP = 220
const ELITE_FIRST = 40
const ELITE_EVERY = 45
const WIN_DELAY = 2.5
const BOSS_RING_EVERY = 6
const SURGES = [60, 150, 240]
const SURGE_SIZE = 40
const WORM_LINE = 6

/** Kinds unlock with the clock; weights are relative */
const MIX: { kind: EnemyKind; from: number; weight: number }[] = [
  { kind: 'bug', from: 0, weight: 10 },
  { kind: 'virus', from: 25, weight: 4 },
  { kind: 'leak', from: 70, weight: 2 },
  { kind: 'daemon', from: 120, weight: 1 },
  { kind: 'spammer', from: 50, weight: 1 },
  { kind: 'worm', from: 90, weight: 2 },
  { kind: 'locker', from: 160, weight: 0.5 },
]

/** Seconds since the boss fell, and when the boss next throws a ring: not part of Run, so kept per run here */
const bossClocks = new WeakMap<Run, { won: number; ring: number; surge: number }>()
const clocks = (run: Run) => {
  let c = bossClocks.get(run)
  if (!c) bossClocks.set(run, (c = { won: 0, ring: 0, surge: 0 }))
  return c
}

export const spawnRate = (t: number) => 2 + 10 * Math.min(1, t / 240)

function pickKind(run: Run, elite: boolean): EnemyKind {
  const open = MIX.filter((m) => run.t >= m.from && !(elite && m.kind === 'bug'))
  let roll = run.rng() * open.reduce((a, m) => a + m.weight, 0)
  for (const m of open) {
    roll -= m.weight
    if (roll < 0) return m.kind
  }
  return open[0].kind
}

/** A worm line: a head and five segments trailing behind it, each following the one ahead */
function wormLine(run: Run, angle: number, hx: number, hz: number) {
  let ahead: Enemy | undefined
  for (let i = 0; i < WORM_LINE; i++) {
    const seg = makeEnemy(run, 'worm', hx + Math.sin(angle) * 0.9 * i, hz + Math.cos(angle) * 0.9 * i)
    if (ahead) leaders.set(seg, ahead)
    run.enemies.push(seg)
    ahead = seg
  }
}

/** Half-width of the slice behind the player where nothing spawns (radians): you never get jumped from where you can't see */
export const BLIND = (60 * Math.PI) / 180

/** Anywhere around the player except straight behind */
function spawnAngle(run: Run, input: PlayerInput) {
  return Math.atan2(input.dir.x, input.dir.z) + (run.rng() * 2 - 1) * (Math.PI - BLIND)
}

function spawnOnRing(run: Run, input: PlayerInput, elite: boolean) {
  const angle = spawnAngle(run, input)
  ringPoint(input.x, input.z, angle, 26 + run.rng() * 8)
  const kind = pickKind(run, elite)
  if (kind === 'worm' && !elite) wormLine(run, angle, P.x, P.z)
  else run.enemies.push(makeEnemy(run, kind, P.x, P.z, elite))
}

/** At 1:00, 2:30 and 4:00 a ring of 40 closes in from 22 m: bugs first, worms from 2:30 */
function stepSurge(run: Run, input: PlayerInput) {
  const c = clocks(run)
  if (c.surge >= SURGES.length || run.t < SURGES[c.surge]) return
  c.surge++
  run.events.push({ type: 'surge' })
  const kind = run.t >= 150 ? 'worm' : 'bug'
  for (let i = 0; i < SURGE_SIZE; i++) {
    ringPoint(input.x, input.z, (i * Math.PI * 2) / SURGE_SIZE, 22)
    run.enemies.push(makeEnemy(run, kind, P.x, P.z))
  }
}

function bossRing(run: Run, boss: { x: number; z: number }) {
  for (let i = 0; i < 10; i++) {
    ringPoint(boss.x, boss.z, (i * Math.PI * 2) / 10, 3.5)
    run.enemies.push(makeEnemy(run, 'bug', P.x, P.z))
  }
}

function stepBoss(run: Run, dt: number, input: PlayerInput) {
  if (run.bossStage === 0 && run.t >= ARENA.bossAt - 10) {
    run.bossStage = 1
    run.events.push({ type: 'boss', phase: 'warn' })
  }
  if (run.bossStage === 1 && run.t >= ARENA.bossAt) {
    run.bossStage = 2
    ringPoint(input.x, input.z, run.rng() * Math.PI * 2, 30)
    run.enemies.push(makeEnemy(run, 'boss', P.x, P.z))
    clocks(run).ring = BOSS_RING_EVERY
    run.events.push({ type: 'boss', phase: 'spawn' })
  }
  const c = clocks(run)
  if (run.bossStage === 2) {
    const boss = run.enemies.find((e) => e.kind === 'boss' && !e.dead)
    c.ring -= dt
    if (boss && c.ring <= 0) {
      c.ring = BOSS_RING_EVERY
      bossRing(run, boss)
    }
  }
  if (run.bossStage === 3) {
    c.won += dt
    if (c.won >= WIN_DELAY && !run.over) {
      run.over = 'won'
      run.events.push({ type: 'over', won: true })
    }
  }
}

/** Ordinary swarm, elites, and the boss's whole arc */
export function stepSpawn(run: Run, dt: number, input: PlayerInput) {
  if (run.bossStage < 3) {
    run.spawnAcc = Math.min(run.spawnAcc + spawnRate(run.t) * dt, 4)
    while (run.spawnAcc >= 1) {
      run.spawnAcc--
      if (run.enemies.length < CAP) spawnOnRing(run, input, false)
    }
    stepSurge(run, input)
    run.eliteCd -= dt
    if (run.eliteCd <= 0 && run.t >= ELITE_FIRST && run.bossStage < 2) {
      run.eliteCd = ELITE_EVERY
      spawnOnRing(run, input, true)
    }
  }
  stepBoss(run, dt, input)
}
