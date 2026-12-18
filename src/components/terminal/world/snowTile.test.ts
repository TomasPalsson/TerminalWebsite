import { describe, expect, it } from 'vitest'
import { sastrugi, snowTilePixels } from './snowTile'

describe('the wind-packed snow tile', () => {
  it('repeats without a seam', () => {
    for (let k = 0; k < 40; k++) {
      const t = k / 40
      expect(sastrugi(0, t)).toBeCloseTo(sastrugi(1, t), 6)
      expect(sastrugi(t, 0)).toBeCloseTo(sastrugi(t, 1), 6)
    }
  })

  it('stays between flat and full height, and uses most of the range', () => {
    let [low, high] = [1, 0]
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const h = sastrugi(i / 64, j / 64)
      low = Math.min(low, h)
      high = Math.max(high, h)
    }
    expect(low).toBeGreaterThanOrEqual(0)
    expect(high).toBeLessThanOrEqual(1)
    expect(high - low).toBeGreaterThan(0.6)
  })

  it('runs with the wind: it changes less along x than across it', () => {
    let [along, across] = [0, 0]
    for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) {
      const [u, v] = [i / 48, j / 48]
      along += Math.abs(sastrugi(u + 0.004, v) - sastrugi(u, v))
      across += Math.abs(sastrugi(u, v + 0.004) - sastrugi(u, v))
    }
    expect(across).toBeGreaterThan(along * 1.3)
  })

  it('packs lean and height into bytes, level ground in the middle', () => {
    const n = 32
    const data = snowTilePixels(n)
    expect(data.length).toBe(n * n * 4)
    let sum = 0
    for (let i = 0; i < n * n; i++) sum += data[i * 4] + data[i * 4 + 1]
    expect(sum / (n * n * 2)).toBeGreaterThan(110)
    expect(sum / (n * n * 2)).toBeLessThan(145)
  })
})
