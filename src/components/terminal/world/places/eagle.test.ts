import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../random'
import { SEA_LEVEL, groundAt, shoreAt } from '../terrain'
import { Eagle, HEED, LIMIT, NEAR, REST, YELPS, YELP_EVERY } from './eagleMind'
import { DROP, PERCH, REACH, ROCK, TOP, heightNear, rockGeometry, stackParts } from './eagleRock'
import { YELP } from './eagleSound'
import { SKERRY } from './sealsLayout'

describe("the eagle's rock", () => {
  it('stands in the water off the beach, out of reach, clear of the seals', () => {
    expect(groundAt(ROCK.x, ROCK.z)).toBeLessThan(SEA_LEVEL - 0.5)
    expect(shoreAt(ROCK.x) - ROCK.z).toBeGreaterThan(6)
    expect(Math.hypot(ROCK.x - SKERRY.x, ROCK.z - SKERRY.z)).toBeGreaterThan(20)
  })

  /** Stand-ins for the scanned rocks: lumps two metres across, unwrapped, as `unitShapes` hands them over */
  const shapes = [new THREE.IcosahedronGeometry(1, 2), new THREE.DodecahedronGeometry(1, 1)]

  it('is piled of scanned rocks: a big one, a knob for the bird and smaller ones at its foot, none far from the middle', () => {
    const parts = stackParts(shapes)
    expect(parts.length).toBeGreaterThan(4)
    for (const { shape } of parts) {
      expect(shape.userData.kind).toBe('rock')
      shape.computeBoundingSphere()
      const ball = shape.boundingSphere as THREE.Sphere
      expect(Math.hypot(ball.center.x - ROCK.x, ball.center.z - ROCK.z) + ball.radius * 0.6).toBeLessThan(REACH)
    }
  })

  it('is cut off level at the top, where the bird grips, and its shoulder lies well under that so the tail hangs free', () => {
    const [main, knob] = stackParts(shapes).map((part) => part.shape)
    expect(heightNear(knob, PERCH.x, PERCH.z, 0.6)).toBeGreaterThan(TOP)
    expect(heightNear(main, PERCH.x + 0.04, PERCH.z + 0.14, 0.45)).toBeCloseTo(TOP - DROP, 5)
    const shape = rockGeometry(shapes)
    const position = shape.attributes.position
    let [top, level] = [-Infinity, 0]
    for (let i = 0; i < position.count; i++) {
      top = Math.max(top, position.getY(i))
      if (Math.abs(position.getY(i) - SEA_LEVEL - TOP) < 1e-5) level++
    }
    expect(top - SEA_LEVEL).toBeCloseTo(TOP, 4)
    expect(level).toBeGreaterThan(3)
    expect(DROP).toBeGreaterThan(0.33)
  })

  it('is one mesh with a ball to be culled by: snow on top, wet at the waterline, whitewash under the perch', () => {
    const shape = rockGeometry(shapes)
    const { position, aCoat, color, normal } = shape.attributes
    expect((shape.index?.count ?? position.count) / 3).toBeLessThan(8000)
    expect(shape.boundingSphere?.radius).toBeGreaterThan(1)
    let [snowy, wet, snowInSpray, white] = [0, 0, 0, 0]
    for (let i = 0; i < position.count; i++) {
      const up = position.getY(i) - SEA_LEVEL
      if (aCoat.getY(i) > 0.9) snowy++
      if (aCoat.getZ(i) > 0.9) wet++
      if (aCoat.getY(i) > 0.3 && up < 0.1) snowInSpray++
      if (aCoat.getY(i) > 0.5) expect(normal.getY(i)).toBeGreaterThan(0.5)
      if (color.getX(i) > 0.4) {
        white++
        expect(up).toBeGreaterThan(0.3)
        expect(Math.hypot(position.getX(i) - ROCK.x - PERCH.x, position.getZ(i) - ROCK.z - PERCH.z)).toBeLessThan(1.2)
      }
    }
    expect(snowy).toBeGreaterThan(10)
    expect(wet).toBeGreaterThan(10)
    expect(snowInSpray).toBe(0)
    expect(white).toBeGreaterThan(3)
  })
})

describe('the eagle', () => {
  const steps = (eagle: Eagle, seconds: number, bearing: number, far: number) => {
    let cries = 0
    for (let t = 0; t < seconds; t += 1 / 30) if (eagle.step(1 / 30, bearing, far)) cries++
    return cries
  }

  it('looks about by itself when nobody is near, never further than its neck allows, and keeps quiet', () => {
    const eagle = new Eagle(seededRandom(1))
    const seen = new Set<number>()
    let cries = 0
    for (let t = 0; t < 120; t += 1 / 30) {
      if (eagle.step(1 / 30, 0, HEED + 50)) cries++
      expect(Math.abs(eagle.turn)).toBeLessThanOrEqual(LIMIT + 1e-9)
      seen.add(Math.round(eagle.turn * 4))
    }
    expect(seen.size).toBeGreaterThan(4)
    expect(cries).toBe(0)
  })

  it('holds its head still, then snaps it round: most of the time it is not turning', () => {
    const eagle = new Eagle(seededRandom(2))
    let [still, last] = [0, eagle.turn]
    for (let t = 0; t < 60; t += 1 / 30) {
      eagle.step(1 / 30, 0, HEED + 50)
      if (eagle.turn === last) still++
      last = eagle.turn
    }
    expect(still).toBeGreaterThan(60 * 30 * 0.7)
  })

  it('keeps its eye on somebody on the beach', () => {
    const eagle = new Eagle(seededRandom(3))
    let onThem = 0
    for (let t = 0; t < 60; t += 1 / 30) {
      eagle.step(1 / 30, 0.2, 20)
      if (Math.abs(eagle.turn - (0.2 - REST)) < 0.05) onThem++
    }
    expect(onThem).toBeGreaterThan(60 * 30 * 0.5)
  })

  it('cries once when somebody comes close, throwing its head back, and not again for a while', () => {
    const eagle = new Eagle(seededRandom(4))
    steps(eagle, 30, 0, 40)
    expect(steps(eagle, 0.5, 0, NEAR - 2)).toBe(1)
    expect(eagle.cry).toBeLessThan(YELPS * YELP_EVERY)
    expect(eagle.nod).toBeLessThan(-0.2)
    expect(steps(eagle, 5, 0, NEAR - 2)).toBe(0)
    expect(eagle.nod).toBeCloseTo(0, 2)
    steps(eagle, 2, 0, 40)
    expect(steps(eagle, 2, 0, NEAR - 2)).toBe(0)
  })

  it('ducks and cries when a snowball finds it, and sits up again', () => {
    const eagle = new Eagle(seededRandom(5))
    steps(eagle, 3, 0, 60)
    eagle.startle()
    expect(eagle.duck).toBe(1)
    expect(steps(eagle, 0.2, 0, 60)).toBe(1)
    steps(eagle, 2, 0, 60)
    expect(eagle.duck).toBe(0)
  })

  it('yelps high and falling', () => {
    expect(YELP[0]).toBeGreaterThan(YELP[1])
    expect(YELP[1]).toBeGreaterThan(1200)
  })
})
