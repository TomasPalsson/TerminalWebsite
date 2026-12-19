import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { EARTH, MONUMENT, MOON, SITE, SUN, UP } from './spaceLayout'

describe('the trip to the moon', () => {
  it('lands where the sun is up and the Earth hangs low above the horizon', () => {
    expect(SUN.dot(UP)).toBeGreaterThan(0.3)
    const earth = EARTH.at.clone().sub(SITE).normalize()
    const elevation = THREE.MathUtils.radToDeg(Math.asin(earth.dot(UP)))
    expect(elevation).toBeGreaterThan(15)
    expect(elevation).toBeLessThan(35)
  })

  it('stands the monolith on the ground', () => {
    expect(MONUMENT.at.distanceTo(MOON.at)).toBeCloseTo(MOON.r, 5)
  })
})
