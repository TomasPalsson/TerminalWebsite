import { dropGem } from './simKill'
import type { Crate, Run } from './types'

const MIN = 3
const MAX = 5
const CRATE_HP = 30
/** Seconds until the next crate appears, per run */
const timers = new WeakMap<Run, number>()

export function placeCrate(run: Run, rng: () => number = run.rng) {
  const a = rng() * Math.PI * 2
  const d = 8 + rng() * 30
  run.crates.push({ id: run.nextId++, x: Math.sin(a) * d, z: Math.cos(a) * d, hp: CRATE_HP })
}

/** Tops the floor back up: quickly under three crates, slowly up to five */
export function stepCrates(run: Run, dt: number) {
  if (run.crates.length >= MAX) return
  const left = (timers.get(run) ?? 3) - dt
  if (left > 0) return void timers.set(run, left)
  placeCrate(run)
  timers.set(run, run.crates.length < MIN ? 3 : 12)
}

/** Damage a crate; at 0 it breaks into one gem (heart 40%, magnet 25%, bomb 35%) */
export function hurtCrate(run: Run, c: Crate, dmg: number) {
  c.hp -= dmg
  if (c.hp > 0) return
  run.crates.splice(run.crates.indexOf(c), 1)
  run.events.push({ type: 'crate', x: c.x, z: c.z })
  const roll = run.rng()
  if (roll < 0.4) dropGem(run, 'heart', c.x, c.z, 30)
  else if (roll < 0.65) dropGem(run, 'magnet', c.x, c.z, 0)
  else dropGem(run, 'bomb', c.x, c.z, 0)
}
