import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { withinEarshot } from '../earshot'
import { PLACES, groundAt } from '../terrain'
import { SIGHTS } from '../sights'
import { geyserGeometry, moundShape } from './geyserBuild'
import { Cycle, DOME, DRAIN, QUIET, SINK, TALLEST, TWICE, columnAt, domeAt, surfaceAt } from './geyserCycle'
import { PUFFS, jetGeometry, jetMaterial, launch, thin } from './geyserJet'
import { GROUND, MOUND, POOL, RING, SITE, SOLIDS, WATER, bowlAt, landAt, postAt, reachAt, sinterAt, widthAt } from './geyserLayout'
import { layoutWood } from './woodLayout'

/** Every burst of the first hour */
function hour(seed = 11) {
  const cycle = new Cycle(seed)
  const bursts = []
  for (let t = 0; t < 3600; t += 0.25) {
    const seen = cycle.step(t)
    if (seen?.kind === 'burst') bursts.push({ ...seen.burst, seen: t })
  }
  return bursts
}

describe('when the geyser goes off', () => {
  it('keeps a minute to a minute and a half between eruptions, and now and then bursts twice', () => {
    const bursts = hour()
    const gaps = bursts.slice(1).map((b, i) => b.at - bursts[i].at)
    const long = gaps.filter((g) => g > TWICE.most)
    const short = gaps.filter((g) => g <= TWICE.most)
    expect(long.length).toBeGreaterThan(30)
    for (const gap of long) expect(gap >= QUIET.least && gap <= QUIET.most).toBe(true)
    for (const gap of short) expect(gap).toBeGreaterThanOrEqual(TWICE.least)
    expect(short.length / long.length).toBeGreaterThan(0.12)
    expect(short.length / long.length).toBeLessThan(0.6)
    // Never three in a row
    gaps.forEach((gap, i) => expect(gap <= TWICE.most && gaps[i + 1] <= TWICE.most).toBe(false))
  })

  it('throws its column ten to fifteen metres up, a second burst lower', () => {
    const bursts = hour()
    bursts.forEach((b, i) => {
      const second = i > 0 && b.at - bursts[i - 1].at <= TWICE.most
      let top = 0
      for (let s = 0; s < 8; s += 0.05) top = Math.max(top, columnAt(s, b.power))
      if (second) expect(top).toBeLessThan(10)
      else expect(top > 9.9 && top <= TALLEST + 0.01, `${top}`).toBe(true)
      expect(columnAt(7, b.power)).toBe(0)
    })
  })

  it('is the same on every visit, and is told of each burst once however the clock is stepped', () => {
    expect(hour().map((b) => b.at)).toEqual(hour().map((b) => b.at))
    const cycle = new Cycle()
    expect(cycle.step(0)).toBeNull()
    const first = cycle.next
    expect(cycle.step(first.at - DOME / 2)).toEqual({ kind: 'swell', burst: first })
    expect(cycle.step(first.at - DOME / 3)).toBeNull()
    expect(cycle.step(first.at + 0.01)).toEqual({ kind: 'burst', burst: first })
    expect(cycle.step(first.at + 0.02)).toBeNull()
    // Somebody who comes late is told of the last one only
    const late = new Cycle()
    const seen = late.step(1000)
    expect(seen?.kind).toBe('burst')
    expect(seen?.burst).toBe(late.last)
    expect(late.next.at).toBeGreaterThan(1000)
    expect(late.count).toBeGreaterThan(8)
  })

  it('domes before it bursts, empties after, and is full again long before the next', () => {
    expect(domeAt(DOME + 1)).toBe(0)
    expect(domeAt(DOME / 2)).toBeCloseTo(0.5, 5)
    expect(domeAt(0.001)).toBeGreaterThan(0.99)
    expect(domeAt(-0.1)).toBe(0)
    expect(surfaceAt(3, (DRAIN.empty + DRAIN.fill) / 2, 60)).toBeCloseTo(-SINK, 5)
    for (let t = 0; t < 40; t += 0.7) expect(Math.abs(surfaceAt(t, DRAIN.full + t, 30))).toBeLessThan(0.09)
    expect(DRAIN.full).toBeLessThan(QUIET.least - 10)
    // The bowl is never asked to hold water below its pipe
    expect(SINK).toBeLessThan(MOUND.bowl * 0.62 + 0.1)
  })
})

describe('where the geyser stands', () => {
  it('is on open, level ground, away from every place and every tree', () => {
    for (const place of Object.values(PLACES)) expect(Math.hypot(place.x - SITE.x, place.z - SITE.z)).toBeGreaterThan(place.r + 20)
    for (let a = 0; a < 6.3; a += 0.4) expect(Math.abs(groundAt(SITE.x + Math.cos(a) * RING.r, SITE.z + Math.sin(a) * RING.r) - GROUND)).toBeLessThan(0.8)
    for (const tree of layoutWood().trees) expect(Math.hypot(tree.x - SITE.x, tree.z - SITE.z)).toBeGreaterThan(RING.r + 1)
  })

  it('is on the map as a sight, and its pool is heard from the rope', () => {
    expect(SIGHTS.some((s) => s.name === 'Geyser' && s.x === SITE.x && s.z === SITE.z)).toBe(true)
    expect(withinEarshot('simmer', SITE.x + 20, SITE.z)).toBe(true)
    expect(withinEarshot('simmer', SITE.x, SITE.z + 70)).toBe(false)
  })

  it('has a bowl that holds its water, and an apron that runs out under the snow inside the ring', () => {
    expect(sinterAt(0, 0)).toBeCloseTo(MOUND.rim - MOUND.bowl, 5)
    expect(bowlAt(POOL.r)).toBe(0)
    expect(widthAt(0)).toBeCloseTo(POOL.r, 5)
    expect(widthAt(SINK)).toBeGreaterThanOrEqual(POOL.throat)
    for (let down = 0; down < MOUND.bowl * 0.62; down += 0.05) expect(Math.abs(bowlAt(widthAt(down)) - down)).toBeLessThan(0.01)
    for (let a = 0; a < 6.3; a += 0.2) {
      const reach = reachAt(a)
      expect(reach).toBeLessThan(RING.r - 0.5)
      expect(sinterAt(Math.cos(a) * (POOL.r + 0.1), Math.sin(a) * (POOL.r + 0.1))).toBeGreaterThan(WATER)
      expect(sinterAt(Math.cos(a) * reach, Math.sin(a) * reach)).toBeLessThan(0)
    }
  })

  it('keeps the walker out of the pool and lets them between the posts', () => {
    const [pool, ...posts] = SOLIDS as { x: number; z: number; r: number }[]
    expect(pool.r).toBeGreaterThan(POOL.r)
    expect(posts.length).toBe(RING.posts)
    posts.forEach((post, i) => {
      const next = postAt((i + 1) % RING.posts)
      expect(Math.hypot(post.x - SITE.x - next.x, post.z - SITE.z - next.z)).toBeGreaterThan(1.5)
    })
  })
})

describe('what the geyser is built of', () => {
  it('is one shape with real bounds, snow only out on the apron and wet round the pool', () => {
    const stone = new THREE.IcosahedronGeometry(1, 1)
    const g = geyserGeometry([stone])
    expect(moundShape().index?.count).toBeLessThan(9000)
    const sphere = g.boundingSphere
    expect(sphere && sphere.radius > RING.r && sphere.radius < RING.r + 2).toBe(true)
    expect(g.attributes.position.count / 3).toBeLessThan(9000)
    const { position: p, aCoat: coat } = g.attributes
    for (let i = 0; i < 3000; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i))
      if (r < 2) expect(coat.getY(i)).toBe(0)
      if (r < 1.5) expect(coat.getZ(i)).toBeGreaterThan(0.8)
    }
    expect(landAt(0, 0)).toBe(0)
  })

  it('draws fewer puffs on a graphics card that has to be spared, and keeps two bursts apart', () => {
    const cloud = jetGeometry()
    const jet = jetMaterial()
    thin(cloud, jet, 'minimal')
    expect(cloud.instanceCount).toBe(PUFFS.minimal)
    expect(jet.few.value).toBe(1)
    thin(cloud, jet, 'high')
    expect(cloud.instanceCount).toBe(PUFFS.high)
    expect(PUFFS.minimal).toBeLessThan(PUFFS.high / 3)
    // The first puffs are a fair share of water, steam and wisp
    const kinds = Array.from(cloud.attributes.aKind.array as Float32Array).slice(0, PUFFS.minimal)
    for (const kind of [0, 1, 2]) expect(kinds.filter((k) => k === kind).length).toBeGreaterThanOrEqual(PUFFS.minimal / 4.2)
    launch(jet, { at: 30, power: 0.9 }, 1)
    launch(jet, { at: 35, power: 0.5 }, 2)
    expect(jet.bursts.map((b) => b.x).sort()).toEqual([30, 35])
    expect(cloud.boundingSphere?.radius).toBeGreaterThan(TALLEST)
  })
})
