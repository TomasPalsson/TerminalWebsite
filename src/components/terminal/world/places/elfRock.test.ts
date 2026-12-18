import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  GIFTS, KNOCKS, KNOCK_LENGTH, NOTES, ORDER, WINDOWS, bellSwing, gazeAt, leaveGift, noGift, relightAt, stepGift, windowLevel,
} from './elfRockBehaviour'
import { rockField, hitRock } from './elfRockField'
import { plan } from './elfRockLayout'
import { buildElfRock, cornersOfSize } from './elfRockBuild'
import { KIND, trodden } from './elfRockSprites'
import { BOULDERS, withStones } from './elfRockStones'
import { icicles } from './elfRockVillage'

/** Stand-ins for the scanned rocks: anything with corners, normals and a place on a picture */
const SHAPES = [new THREE.IcosahedronGeometry(1, 1), new THREE.BoxGeometry(2, 1.4, 1.6)]

describe('the knock', () => {
  it('comes in three knocks, in order', () => {
    expect(KNOCKS).toHaveLength(3)
    expect([...KNOCKS].sort((a, b) => a - b)).toEqual(KNOCKS)
  })

  it('leaves every window lit before the knock and after it', () => {
    for (let w = 0; w < WINDOWS; w++) {
      expect(windowLevel(-1, w)).toBe(1)
      expect(windowLevel(KNOCK_LENGTH + 0.1, w)).toBe(1)
    }
  })

  it('puts the windows out one after another, and all of them are dark at once for a while', () => {
    ORDER.slice(0, -1).forEach((w, i) => {
      const t = 1.9 + i * 0.3 + 0.25
      expect(windowLevel(t, w)).toBe(0)
      expect(windowLevel(t, ORDER[i + 1])).toBe(1)
    })
    const allDark = 1.9 + (WINDOWS - 1) * 0.3 + 0.8
    for (let w = 0; w < WINDOWS; w++) expect(windowLevel(allDark, w)).toBe(0)
  })

  it('lights them up again in the same order, one by one', () => {
    const times = ORDER.map(relightAt)
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    expect(new Set(times).size).toBe(WINDOWS)
  })
})

describe('the gift', () => {
  it('stays as it is while you keep looking at it', () => {
    const left = leaveGift()
    expect(stepGift(left, 'at')).toEqual({ state: left, changed: false })
    expect(stepGift(left, 'between').changed).toBe(false)
  })

  it('becomes the next thing only after you looked away and back', () => {
    let state = leaveGift()
    state = stepGift(state, 'away').state
    expect(state.phase).toBe('away')
    const back = stepGift(state, 'at')
    expect(back.changed).toBe(true)
    expect(back.state.item).toBe(1)
    expect(back.state.phase).toBe('seen')
  })

  it('goes round through every gift and comes back to the coin', () => {
    let state = leaveGift()
    for (let i = 0; i < GIFTS.length; i++) state = stepGift(stepGift(state, 'away').state, 'at').state
    expect(state.item).toBe(0)
  })

  it('does nothing when there is no gift', () => {
    expect(stepGift(noGift, 'away').state).toEqual(noGift)
    expect(stepGift(noGift, 'at').changed).toBe(false)
  })

  it('tells looking from looking away', () => {
    expect(gazeAt(0.99, 2)).toBe('at')
    expect(gazeAt(-0.5, 2)).toBe('away')
    expect(gazeAt(0.99, 12)).toBe('away')
    expect(gazeAt(0.6, 3)).toBe('between')
  })
})

describe('bell and notes', () => {
  it('swings and then settles', () => {
    expect(bellSwing(0)).toBeGreaterThan(bellSwing(1))
    expect(bellSwing(10)).toBe(0)
    expect(bellSwing(-1)).toBe(0)
  })

  it('gives every mushroom a different note', () => {
    expect(new Set(NOTES).size).toBe(NOTES.length)
  })
})

describe('the rock', () => {
  const { field, doors, windows } = plan()

  it('is solid in the middle and open outside', () => {
    expect(field(0, 1.2, -0.3)).toBeLessThan(0)
    expect(field(0, 1, 4)).toBeGreaterThan(0)
    expect(field(0, 6, 0)).toBeGreaterThan(0)
  })

  it('is about three and a half metres high', () => {
    const top = hitRock(rockField([]), [-0.5, 6, -0.5], [0, -1, 0]).at[1]
    expect(top).toBeGreaterThan(3)
    expect(top).toBeLessThan(3.8)
  })

  it('has every door and window on the surface, facing out', () => {
    for (const d of [...doors, ...windows]) {
      expect(Number.isFinite(d.at[0] + d.at[1] + d.at[2] + d.yaw)).toBe(true)
      expect(Math.cos(d.yaw)).toBeGreaterThan(0)
    }
  })

  it('is skinned from a field that is the true one wherever the skin can be', () => {
    const { pockets } = plan()
    const [exact, quick] = [rockField(pockets), rockField(pockets, true)]
    for (let i = 0; i < 4000; i++) {
      const [x, y, z] = [Math.sin(i * 12.9898) * 2.8, 1.75 + Math.sin(i * 78.233) * 1.95, Math.sin(i * 37.719) * 2.3]
      const d = exact(x, y, z)
      if (Math.abs(d) < 0.3) expect(quick(x, y, z)).toBe(d)
      else expect(Math.sign(quick(x, y, z))).toBe(Math.sign(d))
    }
  })

  it('has scanned stones lying against it, clear of every door and window', () => {
    for (const b of BOULDERS) {
      expect(field(...b.at), `boulder at ${b.at}`).toBeLessThan(0.4)
      for (const d of [...doors, ...windows]) expect(Math.hypot(b.at[0] - d.at[0], b.at[1] - d.at[1], b.at[2] - d.at[2]) - Math.max(...b.half)).toBeGreaterThan(0.15)
    }
  })

  it('is one geometry with its stones, each corner knowing whether it is a scan', () => {
    const skin = new THREE.SphereGeometry(1, 6, 4)
    const g = withStones(skin, [SHAPES[0].clone().translate(3, 0, 0)])
    const look = g.attributes.aLook
    expect(g.index).toBeNull()
    expect(Object.keys(g.attributes).sort()).toEqual(['aLook', 'normal', 'position'])
    for (let i = 0; i < look.count; i++) expect(look.getZ(i)).toBe(g.attributes.position.getX(i) > 1.5 ? 1 : 0)
  })

  it('hangs its icicles from rock, at the lips of the shelves', () => {
    const hung = icicles(field, -0.45, 1.35, 1.02, 16, 3)
    expect(hung.length).toBeGreaterThan(8)
    const at = new THREE.Vector3()
    hung.forEach((piece) => {
      const box = piece.shape.clone().applyMatrix4(piece.m)
      box.computeBoundingBox()
      at.copy(box.boundingBox!.max)
      const middle = box.boundingBox!.getCenter(new THREE.Vector3())
      expect(Math.abs(field(middle.x, at.y, middle.z))).toBeLessThan(0.06)
      expect(field(middle.x, box.boundingBox!.min.y, middle.z)).toBeGreaterThan(0)
    })
  })

  it('stays inside the budget', () => {
    const built = buildElfRock(SHAPES)
    const tris = (g: { index: { count: number } | null; attributes: { position: { count: number } } }) => (g.index ? g.index.count : g.attributes.position.count) / 3
    const total = tris(built.rock) + tris(built.village) + tris(built.glow) + 2 * tris(built.ferns) + tris(built.sprites)
    expect(total).toBeLessThan(60000)
  })
})

describe('the rock from far off', () => {
  const built = buildElfRock(SHAPES)
  const corners = (g: { index: { count: number } | null; attributes: { position: { count: number } } }) => (g.index ? g.index.count : g.attributes.position.count)

  it('has a skin of far fewer triangles that fills the same room', () => {
    expect(corners(built.rockFar)).toBeLessThan(corners(built.rock) * 0.7)
    built.rock.computeBoundingBox()
    built.rockFar.computeBoundingBox()
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(Math.abs(built.rockFar.boundingBox!.max[axis] - built.rock.boundingBox!.max[axis])).toBeLessThan(0.2)
      expect(Math.abs(built.rockFar.boundingBox!.min[axis] - built.rock.boundingBox!.min[axis])).toBeLessThan(0.2)
    }
  })

  it('leaves out of the village only what is too small to see from there, the smallest first', () => {
    expect(cornersOfSize(built, 0)).toBe(corners(built.village))
    let last = Infinity
    for (const least of [0.02, 0.05, 0.084, 0.12, 0.3]) {
      const kept = cornersOfSize(built, least)
      expect(kept % 3).toBe(0)
      expect(kept).toBeLessThanOrEqual(last)
      last = kept
    }
    // Two pixels from sixty metres: the houses are all still there
    expect(cornersOfSize(built, 0.084)).toBeGreaterThan(corners(built.village) * 0.6)
    expect(cornersOfSize(built, 0.084)).toBeLessThan(corners(built.village))
    expect(cornersOfSize(built, 100)).toBe(0)
    for (let k = 1; k < built.sizes.length; k++) expect(built.sizes[k]).toBeLessThanOrEqual(built.sizes[k - 1])
  })
})

describe('the ways through the snow', () => {
  const marks = trodden()
  it('are pressed flat into the snow, facing up', () => {
    expect(marks.length).toBeGreaterThan(100)
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
    marks.forEach((m) => {
      expect(m.kind).toBe(KIND.tread)
      const [p, q, , r] = m.corners!
      a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2])
      b.set(r[0] - p[0], r[1] - p[1], r[2] - p[2])
      expect(a.cross(b).y).toBeGreaterThan(0)
      m.corners!.forEach((c) => expect(c[1]).toBeCloseTo(0.014))
    })
  })
  it('go round the flat stone and stop short of the rock', () => {
    const field = plan().field
    marks.forEach((m) => {
      expect(Math.hypot(m.at[0], m.at[2] - 2.55)).toBeGreaterThan(0.36)
      expect(field(m.at[0], 0.05, m.at[2])).toBeGreaterThan(0)
    })
  })
})
