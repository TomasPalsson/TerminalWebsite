import { describe, expect, it } from 'vitest'
import { plan } from '../../world/places/elfRockLayout'
import { rockField } from '../../world/places/elfRockField'
import { bodyField, headField } from '../../world/places/farmSheepShape'
import { turfField } from '../../world/places/farmTurf'
import { foxSdf } from '../../world/places/foxShape'
import { HEAD, LEGS, TORSO } from '../../world/places/horsesSdf'
import { catSdf } from './catShape'
import { sample, type Sdf } from './surfaceNets'

type Box = { min: [number, number, number]; max: [number, number, number] }

/** Every grid point, the slow way: what `sample` must agree with wherever the surface can be */
function dense(sdf: Sdf, { min, max }: Box, cell: number) {
  const size = min.map((lo, k) => Math.ceil((max[k] - lo) / cell) + 1)
  const field = new Float32Array(size[0] * size[1] * size[2])
  let i = 0
  for (let z = 0; z < size[2]; z++) for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++) field[i++] = sdf(min[0] + x * cell, min[1] + y * cell, min[2] + z * cell)
  return { field, size }
}

/** Same inside and outside everywhere, and the very same distance at every point next to the surface */
function agrees(sdf: Sdf, box: Box, cell: number) {
  const { field, size } = dense(sdf, box, cell)
  const fast = sample(sdf, box, size, cell)
  const [nx, ny, nz] = size
  const step = [1, nx, nx * ny]
  let near = 0
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + y * nx + z * nx * ny
        expect(fast[i] < 0).toBe(field[i] < 0)
        const at = [x, y, z]
        const bySurface = [0, 1, 2].some((k) => [-1, 1].some((d) => {
          const j = at[k] + d
          return j >= 0 && j < size[k] && field[i + d * step[k]] < 0 !== field[i] < 0
        }))
        if (bySurface) {
          near++
          expect(fast[i]).toBe(field[i])
        }
      }
  return near
}

describe('surface nets sampling', () => {
  it('skips nothing near the surface of a sphere', () => {
    const sphere: Sdf = (x, y, z) => Math.hypot(x, y, z) - 0.7
    expect(agrees(sphere, { min: [-1, -1, -1], max: [1, 1, 1] }, 0.05)).toBeGreaterThan(100)
  })

  it('matches the slow way on the elf rock, noise, pockets and all', () => {
    const field = rockField(plan().pockets)
    expect(agrees(field, { min: [-2.8, -0.2, -2.3], max: [2.8, 3.7, 2.3] }, 0.09)).toBeGreaterThan(1000)
  })
  // Every other field skinned today, with the box and cell its builder uses
  it.each([
    ['cat', catSdf, [-0.24, -0.004, -0.115], [0.21, 0.16, 0.135], 0.006],
    ['fox', foxSdf, [-0.15, -0.004, -0.85], [0.15, 0.46, 0.5], 0.026],
    ['horse torso', TORSO, [-0.4, 0.5, -0.9], [0.4, 1.74, 1.12], 0.075],
    ['horse head', HEAD, [-0.16, 1.1, 0.8], [0.16, 1.78, 1.5], 0.031],
    ['horse legs', LEGS, [-0.3, -0.02, -0.82], [0.3, 0.84, 0.7], 0.052],
    ['sheep fleece', bodyField(), [-0.36, 0.1, -0.64], [0.36, 0.84, 0.64], 0.1],
    ['sheep head', headField(), [-0.19, 0.46, 0.4], [0.19, 0.74, 0.8], 0.028],
    ['turf roof', turfField(), [-0.3, -0.45, -7], [9.9, 3.5, 7], 0.34],
  ] as [string, Sdf, Box['min'], Box['max'], number][])('matches the slow way on the %s', (_, sdf, min, max, cell) => {
    expect(agrees(sdf, { min, max }, cell)).toBeGreaterThan(50)
  })
})
