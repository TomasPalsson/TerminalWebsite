import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { SEA_LEVEL, groundAt } from '../terrain'
import { CABIN_LAMP, DECK, MASTHEAD, NET, RIDING_LIGHT, ROOF, boatGeometries, fittingParts, lightsGeometry, netParts } from './fishingBoatFittings'
import { beacon } from './fishingBoatLight'
import { ANCHOR, BEAM, LENGTH, RODE, SWELL, WATERLINE, headingAt, ride, swellAt, type Ride } from './fishingBoatSwell'
import { PX, Z1 } from './pierLayout'
import { SKERRY } from './sealsLayout'
import { BOX, HALF } from './whaleSchedule'

const at = (t: number): Ride => ride(t, { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 })
/** A quarter of an hour of her night, a look every half second */
const NIGHT = Array.from({ length: 1800 }, (_, i) => at(i * 0.5))

describe('where the fishing boat lies', () => {
  it('is anchored in deep water, clear of the bottom wherever she swings', () => {
    expect(groundAt(ANCHOR.x, ANCHOR.z)).toBeLessThan(SEA_LEVEL - 3)
    for (const p of NIGHT) expect(groundAt(p.x, p.z)).toBeLessThan(SEA_LEVEL - 2.5)
  })

  it('keeps well off the pier, the skerry and the water the whale comes up in', () => {
    for (const p of NIGHT) {
      expect(Math.hypot(p.x - PX, p.z - Math.max(p.z, Z1))).toBeGreaterThan(15)
      expect(Math.hypot(p.x - SKERRY.x, p.z - SKERRY.z)).toBeGreaterThan(30)
      // Her stern is half her length from her middle; the whale's box is where its middle goes, and it is long too
      expect(p.z - LENGTH / 2).toBeGreaterThan(BOX.z1 + HALF)
    }
  })

  it('never strays from her chain: her stem stays the rode from the anchor, give or take its sag', () => {
    for (const p of NIGHT) {
      const [bx, bz] = [p.x + Math.sin(p.yaw) * (LENGTH / 2), p.z + Math.cos(p.yaw) * (LENGTH / 2)]
      expect(Math.abs(Math.hypot(bx - ANCHOR.x, bz - ANCHOR.z) - RODE)).toBeLessThan(0.3)
    }
  })

  it('heads into the wind off the fjord and swings slowly either side of it', () => {
    const headings = NIGHT.map((p) => p.yaw)
    const [least, most] = [Math.min(...headings), Math.max(...headings)]
    expect(most - least).toBeGreaterThan(0.5)
    expect(most - least).toBeLessThan(0.9)
    // Never faster than a few degrees a second
    for (let t = 0; t < 300; t += 1) expect(Math.abs(headingAt(t + 1) - headingAt(t))).toBeLessThan(0.04)
    // Her bow points out to sea
    for (const yaw of headings) expect(Math.cos(yaw)).toBeLessThan(-0.7)
  })
})

describe('how she rides', () => {
  it('reads a swell that stays within its height and rolls in on the shore', () => {
    for (let i = 0; i < 400; i++) expect(Math.abs(swellAt(20 + (i % 20), -70 + i * 0.07, i * 0.37))).toBeLessThan(SWELL * 1.2)
    // The same water a moment later has moved on
    expect(swellAt(30, -60, 0)).not.toBeCloseTo(swellAt(30, -60, 3), 2)
  })

  it('sits in the water: her waterline within a hand of the sea, never her keel out or her rail under', () => {
    for (const p of NIGHT) {
      expect(Math.abs(p.y)).toBeLessThan(SWELL)
      expect(WATERLINE - p.y).toBeGreaterThan(0.6)
      // The low side of her rail, 0.6 m above the water at rest, stays dry at the worst of a roll
      expect(0.6 + p.y - Math.sin(Math.abs(p.roll)) * (BEAM / 2)).toBeGreaterThan(0.3)
    }
  })

  it('pitches and rolls gently, and really does both', () => {
    const [pitch, roll] = [NIGHT.map((p) => Math.abs(p.pitch)), NIGHT.map((p) => Math.abs(p.roll))]
    expect(Math.max(...pitch)).toBeGreaterThan(0.012)
    expect(Math.max(...pitch)).toBeLessThan(0.08)
    expect(Math.max(...roll)).toBeGreaterThan(0.02)
    expect(Math.max(...roll)).toBeLessThan(0.12)
  })

  it('moves smoothly from one frame to the next', () => {
    let before = at(100)
    for (let t = 100 + 1 / 60; t < 130; t += 1 / 60) {
      const now = at(t)
      expect(Math.hypot(now.x - before.x, now.z - before.z)).toBeLessThan(0.02)
      expect(Math.abs(now.y - before.y)).toBeLessThan(0.004)
      expect(Math.abs(now.roll - before.roll)).toBeLessThan(0.003)
      before = now
    }
  })
})

describe('what she carries', () => {
  it('has her mast on the wheelhouse roof with the riding light at its head, the highest thing aboard', () => {
    const made = fittingParts().map((p) => p.shape.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(p.turn ?? [0, 0, 0]))).setPosition(...(p.at ?? [0, 0, 0]))))
    const top = Math.max(...made.map((g) => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).max.y))
    expect(MASTHEAD).toBeGreaterThan(ROOF + 2)
    expect(RIDING_LIGHT[1]).toBeGreaterThan(MASTHEAD)
    expect(top).toBeLessThan(RIDING_LIGHT[1] + 0.2)
    expect(CABIN_LAMP[1]).toBeGreaterThan(DECK + 1)
    expect(CABIN_LAMP[1]).toBeLessThan(ROOF)
  })

  it('has a heap of net on the working deck with floats on it, and more hung over the rail', () => {
    const parts = netParts()
    expect(parts.length).toBeGreaterThan(12)
    expect(NET[2]).toBeLessThan(-0.5)
    for (const p of parts.filter((part) => part.at)) expect((p.at as number[])[1]).toBeGreaterThan(DECK - 0.01)
  })

  it('joins what is made here to the model without touching its pictures', () => {
    const model = new THREE.Group()
    for (let i = 0; i < 2; i++) model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
    const [inside, outside] = boatGeometries(model)
    expect(inside.attributes.position.count).toBe(36)
    expect(outside.attributes.position.count).toBeGreaterThan(36)
    const uv = outside.attributes.uv
    // The model's own corners keep their unwrapping; everything after them is off the picture
    expect(uv.getX(0)).toBeGreaterThanOrEqual(0)
    for (let i = 36; i < uv.count; i += 97) expect(uv.getX(i)).toBe(-1)
    expect(outside.attributes.color.getX(0)).toBe(1)
  })

  it('shines by itself where the lights are, and draws the riding light and its road as two squares', () => {
    const lights = lightsGeometry()
    lights.computeBoundingBox()
    expect((lights.boundingBox as THREE.Box3).max.y).toBeGreaterThan(MASTHEAD)
    expect(Math.max(...Array.from(lights.attributes.color.array))).toBeGreaterThan(1)
    const light = beacon(new THREE.Vector3())
    expect(light.geometry.index?.count).toBe(12)
    expect(light.frustumCulled).toBe(false)
  })
})
