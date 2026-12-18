import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CREATURES, fileOf } from './models'

describe('the list of models', () => {
  const shipped = readdirSync('public/models/world').filter((file) => file.endsWith('.glb')).map((file) => file.replace('.glb', ''))

  it('names every baked model once, and none that is not there', () => {
    expect([...CREATURES].sort()).toEqual(shipped.sort())
    expect(new Set(CREATURES).size).toBe(CREATURES.length)
  })

  it('asks for each by an address that changes with its bytes', () => {
    for (const name of CREATURES) expect(fileOf(name), name).toMatch(new RegExp(`^/models/world/${name}\\.glb\\?v=[0-9a-f]{10}$`))
  })

  it('fetches what stands before the cabin door ahead of what lives far off', () => {
    const place = (name: (typeof CREATURES)[number]) => CREATURES.indexOf(name)
    for (const near of ['horse', 'camp', 'sheep', 'dog'] as const) {
      for (const far of ['seal', 'whale', 'reindeer'] as const) expect(place(near), `${near} before ${far}`).toBeLessThan(place(far))
    }
  })

  it('keeps the models of one place together, so the place is not left waiting for its last one', () => {
    for (const together of [['rocks', 'stump', 'owl', 'owlFlying'], ['raven', 'gull', 'gullStanding'], ['pier', 'rowboat'], ['eider', 'whale']] as const) {
      const places = together.map((name) => CREATURES.indexOf(name))
      expect(Math.max(...places) - Math.min(...places), together.join(' ')).toBe(together.length - 1)
    }
  })
})
