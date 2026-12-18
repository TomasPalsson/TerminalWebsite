import { describe, expect, it } from 'vitest'
import { HIDDEN_LIGHTS } from './lightHunt'
import { SIGHTS } from './sights'
import { PLACES, WORLD_RADIUS } from './terrain'

describe('the sights on the map', () => {
  it('are the church, the puffins, the boat, the swans, the eagle, the geyser and the waterfall, each inside the world', () => {
    expect(SIGHTS.map((s) => s.name)).toEqual(['Turf church', 'Puffin cliff', 'Fishing boat', 'Whooper swans', "Eagle's rock", 'Geyser', 'Waterfall'])
    for (const s of SIGHTS) expect(Math.hypot(s.x, s.z)).toBeLessThan(WORLD_RADIUS)
  })

  it('stand clear of every place and of each other, so that no two names lie over one another', () => {
    SIGHTS.forEach((s, i) => {
      for (const place of Object.values(PLACES)) expect(Math.hypot(place.x - s.x, place.z - s.z), `${s.name} / ${place.name}`).toBeGreaterThan(12)
      for (const other of SIGHTS.slice(0, i)) expect(Math.hypot(other.x - s.x, other.z - s.z)).toBeGreaterThan(20)
    })
  })

  it('are not places: the lights to find stay twelve, one to a place', () => {
    expect(HIDDEN_LIGHTS.length).toBe(12)
    expect(Object.keys(PLACES).length).toBe(12)
  })
})
