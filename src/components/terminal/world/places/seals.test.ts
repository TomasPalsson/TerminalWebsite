import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt, shoreAt } from '../terrain'
import { BOAT, HALF, PX } from './pierLayout'
import { CALM, Colony, FLEE, QUIET, bed, rest, type SealEvent } from './sealsBehaviour'
import { BERTHS, SKERRY, afloat, edgeFrom, rockAt } from './sealsLayout'
import { GIRTH, dressSeal, flipperShare } from './sealsShape'
import { coat, skerryGeometry } from './sealsSkerry'
import { BOX } from './whaleSchedule'

const FAR = { x: 0, z: 0 }
const PIER = { x: PX - HALF, z: SKERRY.z }
const BEACH = { x: SKERRY.x, z: shoreAt(SKERRY.x) + 4 }
/** Right down at the water, as near as anybody can get */
const WATERLINE = { x: SKERRY.x, z: shoreAt(SKERRY.x) - 0.4 }

function run(colony: Colony, seconds: number, eye: { x: number; z: number }, seen: SealEvent[] = []) {
  for (let t = 0; t < seconds; t += 1 / 30) {
    colony.step(1 / 30, eye)
    seen.push(...colony.events.splice(0))
  }
  return seen
}

describe('the skerry', () => {
  it('lies in the water, to be watched from the beach and the pier and reached from neither', () => {
    expect(groundAt(SKERRY.x, SKERRY.z)).toBeLessThan(SEA_LEVEL - 1.5)
    for (const from of [PIER, WATERLINE]) {
      const d = Math.hypot(from.x - SKERRY.x, from.z - SKERRY.z)
      expect(d).toBeGreaterThan(8)
      expect(d).toBeLessThan(20)
    }
  })

  it('keeps clear of the whale and the boat', () => {
    expect(SKERRY.z).toBeGreaterThan(BOX.z1 + 15)
    expect(Math.hypot(BOAT.x - SKERRY.x, BOAT.z - SKERRY.z)).toBeGreaterThan(12)
  })

  it('is low: rock under every seal, nothing higher than a step, water all round', () => {
    for (const b of BERTHS) {
      expect(rockAt(b.x, b.z)).toBeGreaterThan(0.25)
      expect(rockAt(b.x, b.z)).toBeLessThan(0.85)
    }
    for (let a = 0; a < 6.28; a += 0.3) expect(rockAt(SKERRY.x + Math.sin(a) * 6.4, SKERRY.z + Math.cos(a) * 6.4)).toBeLessThan(-0.5)
  })

  it('gives every seal room of its own and a short way into the water', () => {
    BERTHS.forEach((a, i) => {
      for (const b of BERTHS.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.8)
      const edge = edgeFrom(a.x, a.z)
      expect(Math.hypot(edge.x - a.x, edge.z - a.z)).toBeLessThan(2.5)
      expect(afloat(edge.x + Math.sin(edge.yaw) * 1.4, edge.z + Math.cos(edge.yaw) * 1.4)).toBe(true)
    })
  })
})

describe('the seals', () => {
  it('stay hauled out while nobody is near, and somebody on the pier or back up the beach is not near', () => {
    for (const eye of [FAR, PIER, BEACH]) {
      const colony = new Colony(4)
      const seen = run(colony, 90, eye)
      expect(colony.hauled).toBe(BERTHS.length)
      expect(seen.some((e) => e.kind === 'splash')).toBe(false)
      for (const s of colony.seals) expect(Math.hypot(s.x - s.berth.x, s.z - s.berth.z)).toBeLessThan(0.05)
    }
  })

  it('grunt, yawn and move about a little while they lie there', () => {
    const colony = new Colony(4)
    const lifts = new Set<string>()
    const seen: SealEvent[] = []
    for (let i = 0; i < 60; i++) {
      run(colony, 1, FAR, seen)
      lifts.add(colony.seals.map((s) => s.lift.toFixed(1)).join())
    }
    expect(seen.some((e) => e.kind === 'grunt')).toBe(true)
    expect(seen.some((e) => e.kind === 'yawn')).toBe(true)
    expect(lifts.size).toBeGreaterThan(5)
  })

  it('turn their heads to whoever comes near enough to mind', () => {
    const colony = new Colony(4)
    run(colony, 4, PIER)
    const watcher = colony.seals[0]
    const bearing = Math.atan2(PIER.x - watcher.x, PIER.z - watcher.z) - watcher.yaw
    const want = Math.max(-1.25, Math.min(1.25, Math.atan2(Math.sin(bearing), Math.cos(bearing))))
    expect(watcher.turn).toBeCloseTo(want, 1)
    expect(watcher.lift).toBeGreaterThan(0.35)
  })

  it('go into the water one after another when somebody walks down to the waterline', () => {
    const colony = new Colony(4)
    expect(Math.hypot(WATERLINE.x - SKERRY.x, WATERLINE.z - SKERRY.z)).toBeLessThan(FLEE)
    const seen = run(colony, 14, WATERLINE)
    const splashes = seen.filter((e) => e.kind === 'splash')
    expect(seen[0].kind).toBe('bark')
    expect(splashes.map((e) => e.seal).sort()).toEqual([0, 1, 2, 3])
    expect(colony.hauled).toBe(0)
  })

  it('leave at different moments', () => {
    const colony = new Colony(4)
    const left: number[] = []
    for (let t = 0; t < 14; t += 1 / 30) {
      colony.step(1 / 30, WATERLINE)
      for (const e of colony.events.splice(0)) if (e.kind === 'splash') left.push(t)
    }
    for (let i = 1; i < left.length; i++) expect(left[i] - left[i - 1]).toBeGreaterThan(0.5)
  })

  it('come up further out, in open water, heads out and looking back', () => {
    const colony = new Colony(4)
    const seen = run(colony, 16, WATERLINE)
    expect(seen.filter((e) => e.kind === 'surface').length).toBeGreaterThanOrEqual(BERTHS.length)
    for (const s of colony.seals.filter((s) => s.mode === 'bob' && s.t > 2)) {
      expect(afloat(s.x, s.z)).toBe(true)
      expect(Math.hypot(s.x - WATERLINE.x, s.z - WATERLINE.z)).toBeGreaterThan(FLEE)
      expect(s.pitch).toBeGreaterThan(0.9)
      // The belly is under, the head is not
      expect(s.y).toBeLessThan(-0.25)
      expect(s.y + Math.sin(s.pitch) * 0.8 * s.berth.size).toBeGreaterThan(0.15)
      const facing = Math.atan2(WATERLINE.x - s.x, WATERLINE.z - s.z) - s.yaw
      expect(Math.abs(Math.atan2(Math.sin(facing), Math.cos(facing)))).toBeLessThan(0.3)
    }
    expect(colony.seals.filter((s) => s.mode === 'bob').length).toBeGreaterThan(1)
  })

  it('stay out for as long as somebody stands there', () => {
    const colony = new Colony(4)
    run(colony, 120, WATERLINE)
    expect(colony.hauled).toBe(0)
  })

  it('haul out again, one at a time, when it has been quiet a while', () => {
    const colony = new Colony(4)
    run(colony, 14, WATERLINE)
    expect(Math.hypot(BEACH.x - SKERRY.x, BEACH.z - SKERRY.z)).toBeGreaterThan(CALM)
    run(colony, QUIET - 2, BEACH)
    expect(colony.hauled).toBe(0)
    const counts = new Set<number>()
    for (let i = 0; i < 70; i++) {
      run(colony, 1, BEACH)
      counts.add(colony.hauled)
    }
    expect([...counts].sort()).toEqual([0, 1, 2, 3, 4])
    for (const s of colony.seals) {
      expect(s.mode).toBe('rest')
      expect(Math.hypot(s.x - s.berth.x, s.z - s.berth.z)).toBeLessThan(0.3)
      expect(s.y).toBeCloseTo(rockAt(s.x, s.z), 1)
    }
  })

  it('are frightened by a snowball, and for longer', () => {
    const colony = new Colony(4)
    colony.startle()
    run(colony, 14 + QUIET - 4, FAR)
    expect(colony.hauled).toBe(0)
    run(colony, 80, FAR)
    expect(colony.hauled).toBe(BERTHS.length)
  })

  it('turn back if somebody comes while they are climbing out', () => {
    const colony = new Colony(4)
    run(colony, 14, WATERLINE)
    let t = 0
    while (!colony.seals.some((s) => s.mode === 'haul' && s.t > 1) && t++ < 2000) colony.step(1 / 30, BEACH)
    expect(colony.seals.some((s) => s.mode === 'haul')).toBe(true)
    run(colony, 16, WATERLINE)
    expect(colony.hauled).toBe(0)
  })

  it('never sink into the rock or fly over the water, whatever happens', () => {
    const colony = new Colony(9)
    const eyes = [FAR, WATERLINE, BEACH, PIER, WATERLINE, FAR]
    for (let i = 0; i < 6 * 40 * 30; i++) {
      colony.step(1 / 30, eyes[Math.floor(i / (40 * 30))])
      for (const s of colony.seals) {
        for (const v of [s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.lift, s.turn, s.tail, s.flip]) expect(Number.isFinite(v)).toBe(true)
        expect(s.y).toBeLessThan(0.75)
        if (s.mode === 'rest' || s.mode === 'shuffle') expect(s.y).toBeGreaterThan(rockAt(s.x, s.z) - 0.2)
        expect(Math.hypot(s.x - SKERRY.x, s.z - SKERRY.z)).toBeLessThan(18)
      }
    }
  })

  it('do the same thing from the same seed', () => {
    const [a, b] = [new Colony(21), new Colony(21)]
    run(a, 40, WATERLINE)
    run(b, 40, WATERLINE)
    expect(a.seals.map((s) => [s.x, s.z, s.mode])).toEqual(b.seals.map((s) => [s.x, s.z, s.mode]))
  })
})

describe('lying down', () => {
  it('carries a seal on its side by its flank, and one on its belly not at all', () => {
    expect(rest(1, 0)).toBe(0)
    expect(rest(1, Math.PI / 2)).toBeCloseTo(0.17, 2)
    expect(rest(1, 1.2)).toBeGreaterThan(0.05)
  })
})

describe('the rock and the body', () => {
  it('is a small mesh, snow on its flat top, kelp-dark at the waterline, nothing drawn far under water', () => {
    const g = skerryGeometry()
    expect(g.index!.count / 3).toBeLessThan(14000)
    expect(g.index!.count / 3).toBeGreaterThan(2000)
    const [p, c] = [g.attributes.position, g.attributes.color]
    let [snowy, dark] = [0, 0]
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) - SEA_LEVEL
      if (h > 0.4 && c.getX(i) > 0.7) snowy++
      if (h > 0 && h < 0.08) {
        dark++
        expect(c.getX(i)).toBeLessThan(0.08)
      }
    }
    expect(snowy).toBeGreaterThan(300)
    expect(dark).toBeGreaterThan(20)
  })

  it('coats the rock by height and steepness', () => {
    const tint = new THREE.Color()
    expect(coat(0.5, 0, 0.5, tint).r).toBeGreaterThan(0.7)
    expect(coat(0.5, 1, 0.5, tint).r).toBeLessThan(0.3)
    expect(coat(0.02, 0, 0.5, tint).g).toBeLessThan(0.06)
  })

  it('makes the seal stouter and marks only its fore flippers for waving', () => {
    const source = new THREE.BufferGeometry()
    // Back, flank, a flipper on each side, the belly between them, a hind flipper
    const points = [[0, 0.38, 0], [0.14, 0.2, 0], [0.08, 0.05, 0.28], [-0.08, 0.05, 0.28], [0, 0.04, 0.28], [0.05, 0.05, -0.7]]
    source.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.flat()), 3))
    source.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 1, 0, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0]), 3))
    const g = dressSeal(source)
    expect(g.attributes.position.getX(1)).toBeCloseTo(0.14 * GIRTH.x)
    expect(Array.from(g.attributes.aFlip.array).map((v) => Math.round(v * 10) / 10)).toEqual([0, 0, 1, -1, 0, 0])
    expect(source.attributes.position.getX(1)).toBeCloseTo(0.14)
    expect(flipperShare(0.08, 0.3, 0.28)).toBe(0)
    const n = g.attributes.normal
    for (let i = 0; i < n.count; i++) expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1)
  })
})

describe('a seal that keeps to the rock and the water', () => {
  it('is carried by what is under its middle or across its chest and hips, whichever is higher', () => {
    for (const berth of BERTHS) {
      for (const yaw of [0, 1, 2.5, 4]) {
        const [dx, dz] = [Math.sin(yaw) * 0.4, Math.cos(yaw) * 0.4]
        const ends = (Math.max(rockAt(berth.x + dx, berth.z + dz), -0.5) + Math.max(rockAt(berth.x - dx, berth.z - dz), -0.5)) / 2
        expect(bed(berth.x, berth.z, yaw, -0.5)).toBeCloseTo(Math.max(rockAt(berth.x, berth.z), ends), 9)
      }
    }
  })

  it('sinks where it is before it swims off: a head that is showing never slides across the water', () => {
    const colony = new Colony()
    const near = { x: SKERRY.x, z: SKERRY.z + 8 }
    const far = { x: SKERRY.x, z: SKERRY.z + 60 }
    let [swam, slid] = [0, 0]
    for (let i = 0; i < 1400; i++) {
      const was = colony.seals.map((s) => ({ x: s.x, z: s.z }))
      colony.step(0.05, i < 200 ? near : far)
      colony.seals.forEach((s, k) => {
        if (s.mode !== 'under' && s.mode !== 'home') return
        const moved = Math.hypot(s.x - was[k].x, s.z - was[k].z)
        swam = Math.max(swam, moved)
        if (s.y > -0.6) slid = Math.max(slid, moved)
      })
    }
    expect(swam).toBeGreaterThan(0.08)
    expect(slid).toBeLessThan(1e-6)
    expect(colony.hauled).toBe(colony.seals.length)
  })
})

