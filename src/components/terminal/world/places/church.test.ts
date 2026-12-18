import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { PLACES, groundAt } from '../terrain'
import { RINGING, STROKE, hourTurned, strokes, swing } from './churchBell'
import { DOORWAY, PITCH, WINDOW, timberParts } from './churchBuild'
import { BELL, FACING, FLOOR, GATE, LANTERN, MARKERS, NAVE, RIDGE, SITE, SOLIDS, TURF, YARD, landAt, toWorld } from './churchLayout'
import { NOTE, carried } from './churchSound'
import { SOD, tufts, turfField, turfGeometry, turfTop } from './churchTurf'
import { bellGeometry, footingStones, gateParts, markerParts, stillGeometry, wallCore, wallStones, weather } from './churchYard'
import { SPOTS } from './cairnsBuild'
import { KIND, mergeKinds } from './stoneSurface'

/** Whether a spot of the world is inside one of the church's solids */
function blocked(x: number, z: number): boolean {
  return SOLIDS.some((s) => {
    if ('r' in s) return Math.hypot(x - s.x, z - s.z) < s.r
    const [c, sn] = [Math.cos(s.turn ?? 0), Math.sin(s.turn ?? 0)]
    const [u, v] = [(x - s.x) * c - (z - s.z) * sn, (x - s.x) * sn + (z - s.z) * c]
    return Math.abs(u) < s.w / 2 && Math.abs(v) < s.d / 2
  })
}
const inWorld = (x: number, z: number) => blocked(toWorld(x, z).x, toWorld(x, z).z)

describe('where the church stands', () => {
  it('is on the low rise west of the cabin, higher than the ground round it', () => {
    const top = groundAt(SITE.x, SITE.z)
    for (let a = 0; a < 6.28; a += 0.4) expect(groundAt(SITE.x + Math.sin(a) * 10, SITE.z + Math.cos(a) * 10)).toBeLessThan(top - 0.35)
    expect(FLOOR).toBeGreaterThanOrEqual(top - 0.01)
    expect(FLOOR - top).toBeLessThan(0.3)
  })

  it('keeps off every other place and off the cairns along the ways', () => {
    const reach = Math.hypot(YARD.x, YARD.front) + 1
    for (const p of Object.values(PLACES)) expect(Math.hypot(p.x - SITE.x, p.z - SITE.z)).toBeGreaterThan(p.r + reach)
    for (const [x, z] of SPOTS) expect(Math.hypot(x - SITE.x, z - SITE.z)).toBeGreaterThan(reach + 1)
  })

  it('looks at the cabin with its door', () => {
    const door = toWorld(0, 10)
    expect(Math.hypot(door.x - PLACES.cabin.x, door.z - PLACES.cabin.z)).toBeLessThan(Math.hypot(SITE.x - PLACES.cabin.x, SITE.z - PLACES.cabin.z) - 9)
    // The frame only turns: it keeps its lengths
    expect(Math.hypot(toWorld(3, 4).x - SITE.x, toWorld(3, 4).z - SITE.z)).toBeCloseTo(5, 6)
    expect(toWorld(0, 1).x - SITE.x).toBeCloseTo(Math.sin(FACING), 6)
  })

  it('has snow under everything in the yard, never above the floor under the nave', () => {
    for (const x of [-NAVE.w / 2, 0, NAVE.w / 2]) for (const z of [-NAVE.l / 2, 0, NAVE.l / 2]) expect(landAt(x, z)).toBeLessThanOrEqual(1e-9)
    expect(landAt(YARD.x, YARD.front)).toBeGreaterThan(-2)
  })
})

describe('walking round it', () => {
  it('stops the walker at the church, the wall and the markers', () => {
    expect(inWorld(0, 0)).toBe(true)
    expect(inWorld(NAVE.w / 2 + 0.3, 1)).toBe(true)
    for (const z of [YARD.back + 1, 0, YARD.front - 1]) for (const side of [-1, 1]) expect(inWorld(side * YARD.x, z)).toBe(true)
    for (const x of [-3, 0, 3]) expect(inWorld(x, YARD.back)).toBe(true)
    for (const x of [-3.5, -1.6, 1.6, 3.5]) expect(inWorld(x, YARD.front)).toBe(true)
    for (const m of MARKERS) expect(inWorld(m.x, m.z)).toBe(true)
  })

  it('leaves the gateway, the path to the door and the way round the church open', () => {
    for (let z = NAVE.l / 2 + 0.5; z < YARD.front + 2; z += 0.25) expect(inWorld(0, z)).toBe(false)
    for (const side of [-1, 1]) for (let z = YARD.back + 1; z < YARD.front - 1; z += 0.5) expect(inWorld(side * 3.4, z)).toBe(false)
    for (let x = -YARD.x + 1; x < YARD.x - 1; x += 0.5) expect(inWorld(x, YARD.back + 1.2)).toBe(false)
  })

  it('stands its markers in the yard, clear of the church, the wall and the path', () => {
    for (const m of MARKERS) {
      expect(Math.abs(m.x)).toBeLessThan(YARD.x - 0.6)
      expect(m.z).toBeGreaterThan(YARD.back + 0.6)
      expect(m.z).toBeLessThan(YARD.front - 0.6)
      expect(Math.abs(m.x) > NAVE.w / 2 + TURF || Math.abs(m.z) > NAVE.l / 2 + 0.8).toBe(true)
      expect(Math.abs(m.x)).toBeGreaterThan(1.2)
      expect(Math.hypot(...m.lean)).toBeGreaterThan(0.08)
      expect(Math.hypot(...m.lean)).toBeLessThan(0.3)
    }
  })
})

describe('the turf', () => {
  it('lies a sod thick on the roof and comes down to the ground as a leaning wall', () => {
    expect(turfTop(0)).toBeCloseTo(RIDGE + SOD, 6)
    expect(turfTop(NAVE.w / 2)).toBeCloseTo(NAVE.wall + SOD, 6)
    expect(turfTop(NAVE.w / 2 + TURF)).toBeLessThan(-0.5)
    expect(turfTop(-1)).toBe(turfTop(1))
    for (let x = 0; x < NAVE.w / 2 + TURF; x += 0.1) expect(turfTop(x + 0.1)).toBeLessThan(turfTop(x))
  })

  it('is solid under the roof, open above it, and stops behind both gables', () => {
    const field = turfField()
    expect(field(0, 1, 0)).toBeLessThan(0)
    expect(field(NAVE.w / 2 + 0.4, 0.5, 1)).toBeLessThan(0)
    expect(field(0, RIDGE + 1, 0)).toBeGreaterThan(0)
    expect(field(NAVE.w / 2 + TURF + 0.5, 1, 0)).toBeGreaterThan(0)
    expect(field(0, 1, NAVE.l / 2 + 0.05)).toBeGreaterThan(0)
  })

  it('is skinned with snow on what faces up and grass on the steep of the roof', () => {
    const g = turfGeometry(0.4)
    const { position, color, aLook, aCoat } = g.attributes
    expect(position.count).toBeGreaterThan(600)
    expect(aLook.count).toBe(position.count)
    expect(aCoat.count).toBe(position.count)
    let [white, green] = [0, 0]
    for (let i = 0; i < color.count; i++) {
      if (color.getZ(i) > 0.8) white++
      else if (color.getY(i) > color.getZ(i) * 1.2) green++
    }
    expect(white).toBeGreaterThan(position.count * 0.15)
    expect(green).toBeGreaterThan(position.count * 0.1)
    expect(tufts(g, 10).length).toBeLessThanOrEqual(30)
  })
})

describe('what is built', () => {
  const size = (parts: { shape: THREE.BufferGeometry }[]) => parts.reduce((n, p) => n + (p.shape.index ? p.shape.index.count : p.shape.attributes.position.count) / 3, 0)

  it('has a tarred front with a door, one lit window over it and a cross above the ridge', () => {
    const parts = timberParts()
    const rooms = parts.filter((p) => p.shape.userData.kind === 'room')
    expect(rooms).toHaveLength(1)
    expect((rooms[0].at as number[])[2]).toBeGreaterThan(NAVE.l / 2)
    expect(WINDOW.y - WINDOW.h / 2).toBeGreaterThan(DOORWAY.h + 0.2)
    // The window fits under the roof where it is
    expect(WINDOW.y + WINDOW.h / 2).toBeLessThan(RIDGE - (WINDOW.w / 2) * Math.tan(PITCH) - 0.1)
    const top = Math.max(...parts.map((p) => (p.at as number[])[1]))
    expect(top).toBeGreaterThan(RIDGE + 0.5)
    expect(LANTERN.z).toBeGreaterThan(NAVE.l / 2 + 0.15)
    expect(Math.abs(LANTERN.x)).toBeGreaterThan(DOORWAY.w / 2 + 0.2)
  })

  it('builds the wall of stones that touch, with the gateway left open and smaller ones on top', () => {
    const stones = wallStones()
    expect(stones.length).toBeGreaterThan(40)
    expect(stones.length).toBeLessThan(60)
    for (const s of stones) {
      expect(s.z === undefined || Math.abs(s.x) > GATE.half + 0.3 || s.z < GATE.z - 1).toBe(true)
      expect(s.y - landAt(s.x, s.z)).toBeGreaterThan(0.1)
      expect(s.y - landAt(s.x, s.z)).toBeLessThan(0.75)
    }
    expect(stones.filter((s) => s.half[1] < 0.22).length).toBeGreaterThan(6)
    for (const lump of wallCore()) expect(Math.abs((lump.at as number[])[0]) > GATE.half || (lump.at as number[])[2] < GATE.z - 1).toBe(true)
    expect(footingStones()).toHaveLength(9)
  })

  it('hangs the bell over the gateway, out of the way of a head', () => {
    expect(BELL.y - 0.36).toBeGreaterThan(GATE.beam)
    expect(BELL.y).toBeLessThan(GATE.post)
    expect(GATE.beam - 0.06 - landAt(0, GATE.z)).toBeGreaterThan(1.95)
    const bell = bellGeometry()
    bell.computeBoundingBox()
    const box = bell.boundingBox as THREE.Box3
    // It hangs from its own origin, so that turning it there swings it
    expect(box.max.y).toBeLessThan(0.2)
    expect(box.min.y).toBeLessThan(-0.3)
    expect(size(gateParts())).toBeLessThan(600)
  })

  it('leans every marker the way it was told', () => {
    for (const m of MARKERS) {
      const [post, arm] = markerParts(m)
      const [px, , pz] = post.at as number[]
      const [ax, ay, az] = arm.at as number[]
      // The arm sits up the post, displaced the way the post leans
      expect(ay).toBeGreaterThan(landAt(m.x, m.z) + m.tall * 0.5)
      expect(Math.hypot(ax - px, az - pz)).toBeLessThan(0.3)
      expect(Math.hypot(ax - m.x, az - m.z)).toBeGreaterThan(0.02)
    }
  })

  it('coats what was built: snow on what faces up, a little light of its own for white paint, none for the bell', () => {
    const flat = new THREE.BoxGeometry(1, 0.1, 1)
    const g = weather(mergeKinds([{ shape: flat, color: '#d8d6cc' }, { shape: new THREE.BoxGeometry(1, 0.1, 1), color: '#17181b', at: [3, 0, 0] }]))
    const { normal, aCoat, color } = g.attributes
    for (let i = 0; i < normal.count; i++) {
      if (normal.getY(i) > 0.9) expect(aCoat.getY(i)).toBeGreaterThan(0.5)
      if (normal.getY(i) < 0.1) expect(aCoat.getY(i)).toBe(0)
      expect(aCoat.getX(i)).toBeCloseTo(color.getX(i) > 0.45 ? 1 : 0.3, 5)
    }
    const bell = bellGeometry()
    for (let i = 0; i < bell.attributes.aCoat.count; i += 7) expect(bell.attributes.aCoat.getY(i)).toBe(0)
  })

  it('joins everything that stands still into one geometry within its budget', () => {
    const rockShape = new THREE.IcosahedronGeometry(1, 2)
    const g = stillGeometry([rockShape])
    const triangles = g.attributes.position.count / 3
    expect(triangles).toBeGreaterThan(8000)
    expect(triangles).toBeLessThan(40000)
    for (const name of ['position', 'normal', 'color', 'aLook', 'aCoat']) expect(g.attributes[name].count).toBe(g.attributes.position.count)
    let rocks = 0
    for (let i = 0; i < g.attributes.aLook.count; i += 3) if (g.attributes.aLook.getZ(i) === KIND.rock) rocks++
    expect(rocks).toBeGreaterThan(50 * 100)
  })
})

describe('the bell', () => {
  it('swings wide at first, dies away, and hangs still before and after', () => {
    expect(swing(-1)).toBe(0)
    expect(swing(RINGING + 1)).toBe(0)
    const early = Math.max(...Array.from({ length: 40 }, (_, i) => Math.abs(swing(i * 0.05))))
    const late = Math.max(...Array.from({ length: 40 }, (_, i) => Math.abs(swing(10 + i * 0.05))))
    expect(early).toBeGreaterThan(0.25)
    expect(early).toBeLessThan(0.55)
    expect(late).toBeLessThan(early * 0.1)
  })

  it('tolls a few times for one pull, each stroke softer, a swing apart', () => {
    const all = strokes()
    expect(all.length).toBeGreaterThanOrEqual(2)
    expect(all.length).toBeLessThanOrEqual(4)
    expect(all[0]).toEqual({ at: 0, strength: 1 })
    all.slice(1).forEach((s, i) => {
      expect(s.strength).toBeLessThan(all[i].strength)
      expect(s.at - all[i].at).toBeCloseTo(STROKE, 6)
    })
  })

  it('knows when the hour has turned, and only then', () => {
    const noon = Date.UTC(2026, 11, 18, 12, 0, 0)
    expect(hourTurned(noon - 500, noon + 500)).toBe(true)
    expect(hourTurned(noon + 500, noon + 1500)).toBe(false)
    expect(hourTurned(noon - 1500, noon - 500)).toBe(false)
    // A clock set back, or a tab left asleep for hours, rings nothing
    expect(hourTurned(noon + 500, noon - 500)).toBe(false)
    expect(hourTurned(noon - 500, noon + 3 * 3600_000)).toBe(false)
  })

  it('is heard softly from the cabin and not from across the fjord', () => {
    expect(carried(0)).toBe(1)
    expect(carried(25)).toBeGreaterThan(0.2)
    expect(carried(25)).toBeLessThan(0.5)
    expect(carried(150)).toBeLessThan(0.02)
    expect(NOTE).toBeLessThan(590)
  })
})
