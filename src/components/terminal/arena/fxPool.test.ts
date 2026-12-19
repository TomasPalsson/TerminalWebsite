import { describe, expect, it } from 'vitest'
import { beams, fires, rings, shards, spawnFx, spheres, stepFx, zaps } from './fxPool'
import type { ArenaEvent, EnemyKind } from './types'

const kinds: EnemyKind[] = ['bug', 'virus', 'leak', 'daemon', 'boss']
const pt = { x: 1, y: 2, z: 3 }

const events: ArenaEvent[] = [
  { type: 'shoot', ...pt },
  { type: 'hit', ...pt, dmg: 12, crit: false },
  { type: 'hit', ...pt, dmg: 30, crit: true },
  ...kinds.flatMap((kind): ArenaEvent[] => [
    { type: 'kill', ...pt, kind, elite: false },
    { type: 'kill', ...pt, kind, elite: true },
  ]),
  { type: 'pickup', kind: 'xp', streak: 3 },
  { type: 'chest', got: ['rapid'] },
  { type: 'hurt', dmg: 5 },
  { type: 'levelup', level: 2 },
  { type: 'zap', points: [pt, { x: 4, y: 2, z: 3 }, { x: 8, y: 2, z: 1 }] },
  { type: 'ping', x: 1, z: 2, radius: 5 },
  { type: 'explode', ...pt, radius: 2 },
  { type: 'boss', phase: 'warn' },
  { type: 'boss', phase: 'spawn' },
  { type: 'boss', phase: 'charge' },
  { type: 'boss', phase: 'dead' },
  { type: 'over', won: true },
]

it('a kill leans its gibs along the killing bolt', () => {
  shards.life.fill(0)
  spawnFx({ type: 'kill', x: 0, y: 1, z: 0, kind: 'bug', elite: false, dx: 1, dz: 0 })
  let vx = 0
  for (let i = 0; i < shards.life.length; i++) if (shards.life[i] > 0) vx += shards.vel[i * 3]
  expect(vx).toBeGreaterThan(0)
})

const alive = () => shards.life.filter((l) => l > 0).length

describe('fx pools', () => {
  it('accepts every event type without throwing', () => {
    events.forEach((e) => expect(() => spawnFx(e)).not.toThrow())
    expect(alive()).toBeGreaterThan(100)
    expect(rings.items.some((b) => b.life > 0)).toBe(true)
    expect(spheres.items.some((b) => b.life > 0)).toBe(true)
    expect(fires.items.some((b) => b.life > 0)).toBe(true)
    expect(beams.items.some((b) => b.life > 0)).toBe(true)
    expect(zaps.life.some((l) => l > 0)).toBe(true)
  })

  it('lets everything fade out and never grows past its pool', () => {
    for (let i = 0; i < 4; i++) events.forEach((e) => spawnFx(e))
    for (let i = 0; i < 400; i++) stepFx(0.016)
    expect(alive()).toBe(0)
    expect(zaps.life.every((l) => l <= 0)).toBe(true)
    expect(shards.pos.every((v) => Number.isFinite(v))).toBe(true)
  })
})
