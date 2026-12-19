import type { Enemy } from './types'

/** Uniform 2 m grid over the arena, rebuilt every step by counting sort so it allocates nothing once warm */
const CELL = 2
const N = 52
const ORIGIN = -52
const start = new Int32Array(N * N + 1)
const cursor = new Int32Array(N * N)
let items = new Int32Array(512)
let cellOf = new Int32Array(512)
let list: Enemy[] = []

const cellIndex = (v: number) => Math.min(N - 1, Math.max(0, Math.floor((v - ORIGIN) / CELL)))

export function buildGrid(enemies: Enemy[]) {
  list = enemies
  if (enemies.length > items.length) {
    items = new Int32Array(enemies.length * 2)
    cellOf = new Int32Array(enemies.length * 2)
  }
  start.fill(0)
  for (let i = 0; i < enemies.length; i++) {
    const c = cellIndex(enemies[i].z) * N + cellIndex(enemies[i].x)
    cellOf[i] = c
    start[c + 1]++
  }
  for (let c = 0; c < N * N; c++) start[c + 1] += start[c]
  cursor.set(start.subarray(0, N * N))
  for (let i = 0; i < enemies.length; i++) items[cursor[cellOf[i]]++] = i
}

/** Fills `out` with the living enemies in the cells that touch the circle (a superset: callers do the exact test) */
export function near(x: number, z: number, r: number, out: Enemy[]): Enemy[] {
  out.length = 0
  const x0 = cellIndex(x - r)
  const x1 = cellIndex(x + r)
  const z0 = cellIndex(z - r)
  const z1 = cellIndex(z + r)
  for (let cz = z0; cz <= z1; cz++) {
    for (let cx = x0; cx <= x1; cx++) {
      const c = cz * N + cx
      for (let k = start[c]; k < start[c + 1]; k++) {
        const e = list[items[k]]
        if (!e.dead) out.push(e)
      }
    }
  }
  return out
}
