import { makeEnemy } from './simEnemy'
import { applyUpgrade } from './upgrades'
import { collectChest } from './simChests'
import { createRun, stepRun, chooseUpgrade } from './sim'
import { resolveSwap, swapOptions } from './simSwap'
import type { ArenaEvent, Enemy, Gem, PlayerInput, Run } from './types'

export const DT = 1 / 30

export function input(over: Partial<PlayerInput> = {}): PlayerInput {
  return { x: 0, y: 1.6, z: 0, dir: { x: 0, y: 0, z: -1 }, muzzle: { x: 0, y: 1.4, z: -0.5 }, firing: false, invulnerable: false, ...over }
}

/** Aims the input from its muzzle at a point */
export function aimAt(inp: PlayerInput, x: number, y: number, z: number) {
  const dx = x - inp.muzzle.x
  const dy = y - inp.muzzle.y
  const dz = z - inp.muzzle.z
  const d = Math.hypot(dx, dy, dz)
  inp.dir = { x: dx / d, y: dy / d, z: dz / d }
}

export const steps = (run: Run, inp: PlayerInput, seconds: number, pick = false) => {
  for (let i = 0; i < seconds / DT; i++) {
    if (pick && run.choices) chooseUpgrade(run, 0)
    if (pick) collectChest(run)
    if (pick && run.swap) resolveSwap(run, swapOptions(run)[0])
    stepRun(run, DT, inp)
  }
}
export const plant = (run: Run, kind: Parameters<typeof makeEnemy>[1], x: number, z: number, elite = false): Enemy => {
  const e = makeEnemy(run, kind, x, z, elite)
  run.enemies.push(e)
  return e
}
export const events = (run: Run, type: ArenaEvent['type']) => run.events.filter((e) => e.type === type)
export const gem = (run: Run, kind: Gem['kind'], value: number) =>
  run.gems.push({ id: run.nextId++, kind, x: 0, y: 0.5, z: 0, value, pulled: false, speed: 0, age: 0 })

/** A run with the random crates out of the way, so shots in tests hit what they aim at */
export const clean = (seed: number) => {
  const run = createRun(seed)
  run.crates.length = 0
  return run
}
export const own = (run: Run, ...ids: Parameters<typeof applyUpgrade>[1][]) => {
  for (const id of ids) for (let i = 0; i < 5; i++) applyUpgrade(run, id)
}
