import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { PLACES, groundAt } from '../terrain'
import { RINGING, STROKE, hourTurned, strokes, swing } from './churchBell'
import { DOORWAY, PITCH, WINDOW, timberParts } from './churchBuild'
import { BELL, FACING, FLOOR, GATE, LANTERN, MARKERS, NAVE, RIDGE, SITE, SOLIDS, TURF, YARD, inChurchyard, landAt, toWorld } from './churchLayout'
import { openGround } from './reindeerGround'
import { openSnow } from './ptarmigansGround'
import { NOTE, carried } from './churchSound'
import { COURSE, COURSES as SOD_COURSES, LEAN, courseAt, sodParts } from './churchSods'
import { SOD, WALL, faceAt, tufts, turfField, turfGeometry, turfTop } from './churchTurf'
import { COURSES, cornerStones, fallenStones, slab, wallCore, wallStones } from './churchWall'
import { bellGeometry, dusted, footingStones, gateParts, markerParts, plinthStones, stillGeometry, weather } from './churchYard'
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

describe('animals', () => {
  it('are told where the yard is: all of it and its wall, and nothing a step outside', () => {
    for (const m of MARKERS) expect(inChurchyard(toWorld(m.x, m.z).x, toWorld(m.x, m.z).z)).toBe(true)
    for (const [x, z] of [[0, 0], [YARD.x, YARD.front], [-YARD.x, YARD.back], [0, GATE.z]]) expect(inChurchyard(toWorld(x, z).x, toWorld(x, z).z)).toBe(true)
    for (const [x, z] of [[YARD.x + 1.5, 0], [0, YARD.front + 1.5], [0, YARD.back - 1.5], [-YARD.x - 1.5, 3]]) expect(inChurchyard(toWorld(x, z).x, toWorld(x, z).z)).toBe(false)
    expect(inChurchyard(toWorld(YARD.x + 1.5, 0).x, toWorld(YARD.x + 1.5, 0).z, 2)).toBe(true)
  })

  it('that roam keep off it: neither reindeer nor ptarmigans count any of it as open ground', () => {
    for (let x = -YARD.x; x <= YARD.x; x += 0.47) {
      for (let z = YARD.back; z <= YARD.front; z += 0.7) {
        const at = toWorld(x, z)
        expect(openGround(at.x, at.z)).toBe(false)
        expect(openSnow(at.x, at.z)).toBe(false)
      }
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
    expect(tufts(g, 10).length).toBeLessThanOrEqual(50)
    // No sprig grows out of the walls: they are cut sods, not sward
    for (const sprig of tufts(turfGeometry())) expect(Math.abs((sprig.at as number[])[0])).toBeLessThan(WALL.out + 0.1)
  })
})

describe('what is built', () => {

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

  it('lays the yard wall in three courses of flat stones, joints broken, with the gateway left open', () => {
    const stones = wallStones()
    expect(stones.length).toBeGreaterThan(140)
    expect(stones.length).toBeLessThan(230)
    for (const s of stones) {
      expect(Math.abs(s.x) > GATE.half + 0.3 || s.z < GATE.z - 1).toBe(true)
      // Flat: longer and deeper than it is tall
      expect(s.half[1]).toBeLessThan(Math.min(s.half[0], s.half[2]))
      const up = s.y - landAt(s.x, s.z)
      const below = COURSES.slice(0, s.course).reduce((sum, h) => sum + h, 0)
      expect(up).toBeGreaterThan(below - 0.1)
      expect(up).toBeLessThan(below + COURSES[s.course as number])
    }
    for (const level of [0, 1, 2]) expect(stones.filter((s) => s.course === level).length).toBeGreaterThan(40)
    // Along the back run, most joints of the second course lie over a stone of the first, not over a joint
    const back = (level: number) => stones.filter((s) => s.course === level && Math.abs(s.z - YARD.back) < 0.1)
    const joints = (level: number) => back(level).map((s) => s.x + s.half[0])
    const broken = joints(1).filter((x) => joints(0).every((j) => Math.abs(j - x) > 0.08))
    expect(broken.length).toBeGreaterThan(joints(1).length * 0.6)
    for (const lump of wallCore()) expect(Math.abs((lump.at as number[])[0]) > GATE.half || (lump.at as number[])[2] < GATE.z - 1).toBe(true)
    expect(cornerStones()).toHaveLength(12)
    for (const s of fallenStones()) expect(Math.abs(s.x) > YARD.x + 0.4 || s.z < YARD.back - 0.4 || s.z > YARD.front + 0.4).toBe(true)
  })

  it('makes a wall stone of a few dozen triangles that fills its box and faces outwards and up', () => {
    const g = slab([0.4, 0.1, 0.3], 5)
    const { position, normal } = g.attributes
    expect(position.count / 3).toBeLessThan(40)
    g.computeBoundingBox()
    const box = g.boundingBox as THREE.Box3
    expect(box.max.x).toBeLessThanOrEqual(0.4 + 1e-6)
    expect(box.max.x - box.min.x).toBeGreaterThan(0.55)
    expect(box.max.y).toBeLessThan(0.13)
    const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3())
    for (let i = 0; i < position.count; i += 3) {
      a.fromBufferAttribute(position, i)
      n.crossVectors(b.fromBufferAttribute(position, i + 1).sub(a), c.fromBufferAttribute(position, i + 2).sub(a))
      // Every face is wound to be seen from outside, and its corners say so too
      expect(n.dot(a.setY(Math.max(a.y, 0) + 0.2))).toBeGreaterThan(0)
      expect(n.dot(c.fromBufferAttribute(normal, i))).toBeGreaterThan(0)
    }
  })

  it('stands the sod walls on a course of stones, with scanned ones at their ends', () => {
    expect(footingStones()).toHaveLength(9)
    const plinth = plinthStones()
    expect(plinth.length).toBeGreaterThan(10)
    for (const s of plinth) {
      expect(Math.abs(s.x)).toBeGreaterThan(faceAt(0))
      expect(Math.abs(s.z)).toBeLessThan(NAVE.l / 2)
      expect(s.y - landAt(s.x, s.z)).toBeLessThan(0.3)
    }
  })
})

describe('the sod walls', () => {
  it('lean in from the foot to the eave, which the roof runs out to', () => {
    expect(faceAt(WALL.top)).toBeCloseTo(WALL.out, 6)
    expect(faceAt(0)).toBeGreaterThan(WALL.out + 0.3)
    expect(turfTop(WALL.out - 0.01)).toBeCloseTo(WALL.top, 1)
    expect(WALL.top).toBeGreaterThan(1.4)
    expect(WALL.top).toBeLessThan(NAVE.wall)
    expect(faceAt(-0.5)).toBeLessThan(NAVE.w / 2 + TURF)
  })

  it('are faced in herringbone: every course leans the other way from the one below, up to the eave', () => {
    expect(SOD_COURSES).toBeGreaterThanOrEqual(5)
    expect(courseAt(SOD_COURSES - 1) + COURSE / 2).toBeLessThan(WALL.top + 0.02)
    expect(courseAt(1) - courseAt(0)).toBeCloseTo(COURSE * Math.cos(Math.atan(WALL.batter)), 6)
    expect(LEAN).toBeGreaterThan(0.5)
    const parts = sodParts()
    const leanOf = (shape: THREE.BufferGeometry) => {
      // The long edge of a sod, from its lowest corner to the highest: which way along the wall it runs
      const p = shape.attributes.position
      let [low, high] = [0, 0]
      for (let i = 1; i < p.count; i++) {
        if (p.getY(i) < p.getY(low)) low = i
        if (p.getY(i) > p.getY(high)) high = i
      }
      return Math.sign(p.getZ(high) - p.getZ(low))
    }
    const middle = (shape: THREE.BufferGeometry) => (shape.computeBoundingBox(), (shape.boundingBox as THREE.Box3).getCenter(new THREE.Vector3()))
    const sods = parts.filter((part) => part.shape.type === 'BoxGeometry' && !part.at && middle(part.shape).x > 0 && (part.shape.boundingBox as THREE.Box3).getSize(new THREE.Vector3()).z < 0.5)
    expect(sods.length).toBeGreaterThan(120)
    for (const level of [2, 3, 4]) {
      const [here, above] = [level, level + 1].map((k) => sods.filter((part) => Math.abs(middle(part.shape).y - courseAt(k)) < 0.05).map((part) => leanOf(part.shape)))
      expect(here.length).toBeGreaterThan(20)
      expect(Math.sign(here.reduce((sum, v) => sum + v, 0))).toBe(-Math.sign(above.reduce((sum, v) => sum + v, 0)))
    }
    // Every sod lies on the leaning face, a little proud of it, on its own side
    for (const part of sods) expect(Math.abs(middle(part.shape).x - faceAt(middle(part.shape).y))).toBeLessThan(0.12)
  })

  it('have snow blown into them everywhere, and more where they face up', () => {
    const g = dusted(weather(mergeKinds(sodParts())))
    const { aCoat, normal } = g.attributes
    let [least, flat, steep] = [1, 0, 0]
    for (let i = 0; i < aCoat.count; i++) {
      least = Math.min(least, aCoat.getY(i))
      if (normal.getY(i) > 0.95) flat = Math.max(flat, aCoat.getY(i))
      else if (normal.getY(i) < 0.3) steep = Math.max(steep, aCoat.getY(i))
    }
    expect(least).toBeGreaterThanOrEqual(0.3)
    expect(steep).toBeLessThanOrEqual(0.6 + 1e-6)
    expect(flat).toBeGreaterThan(steep)
  })
})

describe('the gate and the graves', () => {
  const size = (parts: { shape: THREE.BufferGeometry }[]) => parts.reduce((n, p) => n + (p.shape.index ? p.shape.index.count : p.shape.attributes.position.count) / 3, 0)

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
    expect(triangles).toBeLessThan(32000)
    for (const name of ['position', 'normal', 'color', 'aLook', 'aCoat']) expect(g.attributes[name].count).toBe(g.attributes.position.count)
    let rocks = 0
    for (let i = 0; i < g.attributes.aLook.count; i += 3) if (g.attributes.aLook.getZ(i) === KIND.rock) rocks++
    // Only the stones the sod walls end against are scanned; the yard wall is laid of slabs
    expect(rocks).toBe(9 * 180)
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
