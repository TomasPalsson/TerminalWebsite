import { describe, expect, it } from 'vitest'
import { BARE, HEATH_GRID, HEATH_SIZE, THIN, WIND, heath } from './heath'
import { PLACES, SEA_LEVEL, groundAt, slopeAt } from './terrain'

const map = heath()
const spot = (k: number): [number, number] => [(((k % HEATH_GRID) + 0.5) / HEATH_GRID - 0.5) * HEATH_SIZE, ((Math.floor(k / HEATH_GRID) + 0.5) / HEATH_GRID - 0.5) * HEATH_SIZE]
const bare = [...map.bare.keys()].filter((k) => map.bare[k] > BARE)

describe('where the wind keeps the ground bare', () => {
  it('is patches, not the whole land and not nothing', () => {
    const land = [...map.bare.keys()].filter((k) => groundAt(...spot(k)) > SEA_LEVEL).length
    expect(bare.length / land).toBeGreaterThan(0.02)
    expect(bare.length / land).toBeLessThan(0.2)
    expect(THIN).toBeLessThan(BARE)
  })

  it('leaves the snow lying on every yard, on the lake and in the sea', () => {
    Object.values(PLACES).forEach((p) => {
      for (let a = 0; a < 6.28; a += 0.4) for (const r of [0, 0.5, 1]) expect(map.at(p.x + Math.cos(a) * p.r * r, p.z + Math.sin(a) * p.r * r)).toBeLessThan(THIN)
    })
    bare.forEach((k) => expect(groundAt(...spot(k))).toBeGreaterThan(SEA_LEVEL + 1))
  })

  it('is on slopes, and more on those that face the wind than on those in its lee', () => {
    let [facing, lee] = [0, 0]
    bare.forEach((k) => {
      const [sx, sz] = slopeAt(...spot(k), 1.2)
      expect(Math.hypot(sx, sz)).toBeGreaterThan(0.05)
      if (sx * WIND[0] + sz * WIND[1] > 0) facing++
      else lee++
    })
    expect(facing).toBeGreaterThan(lee * 1.5)
  })

  it('reads between its points, and is the same map every time', () => {
    const k = bare[Math.floor(bare.length / 2)]
    expect(map.at(...spot(k))).toBeCloseTo(map.bare[k], 5)
    expect(heath()).toBe(map)
    expect(map.at(1000, 1000)).toBe(map.bare[map.bare.length - 1])
  })
})
