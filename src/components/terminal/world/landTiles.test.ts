import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CELLS, FAR, LIGHT, SIZE, STEP, TILES, blockGrid, fullIndex, landBlocks, lightIndex, offSquare, type Grid, type Leave } from './landTiles'
import { SEA_LEVEL, groundAt } from './terrain'

const blocks = landBlocks()
const trianglesOf = (g: THREE.BufferGeometry) => (g.index?.count ?? 0) / 3
const SPAN = SIZE / TILES

/** The height of a shape at (x, z), from whichever of its triangles lies over the spot */
function heightOn(position: Float32Array, index: ArrayLike<number>, x: number, z: number): number {
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
    const det = (position[b + 2] - position[c + 2]) * (position[a] - position[c]) + (position[c] - position[b]) * (position[a + 2] - position[c + 2])
    const u = ((position[b + 2] - position[c + 2]) * (x - position[c]) + (position[c] - position[b]) * (z - position[c + 2])) / det
    const v = ((position[c + 2] - position[a + 2]) * (x - position[c]) + (position[a] - position[c]) * (z - position[c + 2])) / det
    if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return u * position[a + 1] + v * position[b + 1] + (1 - u - v) * position[c + 1]
  }
  return NaN
}

/** Every edge of a set of triangles, and how many triangles share it */
function edges(index: ArrayLike<number>): Map<string, number> {
  const found = new Map<string, number>()
  for (let t = 0; t < index.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [index[t + e], index[t + ((e + 1) % 3)]]
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      found.set(key, (found.get(key) ?? 0) + 1)
    }
  return found
}

describe('the land in tiles', () => {
  it('makes no tile that lies under the sea, and every tile that does not', () => {
    const made = blocks.flatMap((block) => block.tiles)
    expect(made.length).toBeLessThan(TILES * TILES)
    made.forEach((tile) => {
      let top = -Infinity
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) top = Math.max(top, groundAt(tile.x + (i / 8 - 0.5) * SPAN, tile.z + (j / 8 - 0.5) * SPAN))
      expect(top).toBeGreaterThan(SEA_LEVEL - 0.3)
    })
    for (let i = 0; i < TILES; i++)
      for (let j = 0; j < TILES; j++) {
        const [x, z] = [(i + 0.5) * SPAN - SIZE / 2, (j + 0.5) * SPAN - SIZE / 2]
        if (groundAt(x, z) > SEA_LEVEL + 0.5) expect(made.some((tile) => tile.x === x && tile.z === z)).toBe(true)
      }
  })

  it('has every corner where the land is', () => {
    const { position } = blocks[5].tiles[0].full.attributes
    for (let k = 0; k < position.count; k += 97) expect(position.getY(k)).toBeCloseTo(groundAt(position.getX(k), position.getZ(k)), 4)
    expect(position.getX(1) - position.getX(0)).toBeCloseTo(STEP, 5)
  })
})

describe('the lighter tile', () => {
  const grid: Grid = blockGrid(-SIZE / 2 + 4 * SPAN, -SIZE / 2 + 4 * SPAN)
  const cases: [string, Leave][] = [['near', LIGHT], ['far', FAR]]

  it.each(cases)('is lighter, and covers the same ground without a hole (%s)', (_, leave) => {
    for (const [ti, tj] of [[0, 0], [1, 1]]) {
      const [full, light] = [fullIndex(ti, tj), lightIndex(grid, ti, tj, leave)]
      expect(light.length).toBeLessThan(full.length)
      // Closed inside: every edge is shared by two triangles but those along the rim, of which there are as many as before
      const rim = (index: number[]) => [...edges(index).entries()].filter(([, n]) => n === 1).map(([key]) => key).sort()
      expect([...edges(light).values()].every((n) => n <= 2)).toBe(true)
      expect(rim(light)).toEqual(rim(full))
    }
  })

  it.each(cases)('strays from the land by no more than it is allowed (%s)', (_, leave) => {
    const [full, light] = [fullIndex(0, 1), lightIndex(grid, 0, 1, leave)]
    const [x0, z0] = [grid.position[0], grid.position[2] + SPAN]
    let worst = 0
    for (let i = 0; i < 60; i++)
      for (let j = 0; j < 60; j++) {
        const [x, z] = [x0 + ((i + 0.37) / 60) * SPAN, z0 + ((j + 0.61) / 60) * SPAN]
        worst = Math.max(worst, Math.abs(heightOn(grid.position, light, x, z) - heightOn(grid.position, full, x, z)))
      }
    expect(worst).toBeLessThanOrEqual(leave.stray * 1.5)
    expect(Number.isNaN(worst)).toBe(false)
  })

  it('faces up everywhere', () => {
    const light = lightIndex(grid, 1, 0)
    const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    for (let t = 0; t < light.length; t += 3) {
      a.fromArray(grid.position, light[t] * 3)
      b.fromArray(grid.position, light[t + 1] * 3)
      c.fromArray(grid.position, light[t + 2] * 3)
      expect(n.crossVectors(b.sub(a), c.sub(a)).y).toBeGreaterThan(0)
    }
  })

  it('draws a block of four in one go in no more triangles than its tiles take', () => {
    blocks.forEach((block) => {
      expect(trianglesOf(block.far)).toBeLessThanOrEqual(block.tiles.reduce((n, tile) => n + trianglesOf(tile.light), 0))
      block.tiles.forEach((tile) => {
        expect(trianglesOf(tile.full)).toBe(CELLS * CELLS * 2)
        expect(tile.light.attributes.position).toBe(tile.full.attributes.position)
        // Culled by its own ground, not the block's
        expect((tile.full.boundingSphere as THREE.Sphere).radius).toBeLessThan(SPAN * 1.1)
      })
    })
  })

  it('measures how far a walker is from a square', () => {
    expect(offSquare(0, 0, 0, 0, 36)).toBe(0)
    expect(offSquare(17, -17, 0, 0, 36)).toBe(0)
    expect(offSquare(28, 0, 0, 0, 36)).toBe(10)
    expect(offSquare(21, 22, 0, 0, 36)).toBeCloseTo(5, 5)
  })
})
