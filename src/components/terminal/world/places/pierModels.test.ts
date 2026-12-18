import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { boardPick, boardUv, plankGeometry, plankParts } from './pierDeck'
import { BOW_CLEAT, BOW_LANTERN, KEEL, LENGTH, STERN_CLEAT, fittingParts } from './pierHull'
import { MOORINGS, SOLIDS, TOP } from './pierLayout'
import { BARREL, CARGO, STANDING, boatGeometry, cornerOf, intoCorner, planksPicture, propsGeometry } from './pierModels'

/** A square unwrapped over one corner of a picture, as pier.glb carries them */
function square(name: string, [u0, v0, u1, v1]: number[], material: THREE.Material): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1, 1)
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u0, v0, u1, v0, u0, v1, u1, v1]), 2))
  const mesh = new THREE.Mesh(g, material)
  mesh.name = name
  return mesh
}

/** Stand-ins for the baked files: boxes of the scans' sizes, standing on y = 0 */
function fakePier(): THREE.Group {
  const skin = new THREE.MeshStandardMaterial()
  const deck = new THREE.MeshStandardMaterial({ map: new THREE.Texture() })
  const group = new THREE.Group()
  const sizes: Record<string, [number, number, number]> = { barrel: [0.74, 0.91, 0.74], chest: [0.82, 0.35, 0.41], buoy: [0.78, 0.84, 0.15] }
  for (const [name, [w, h, d]] of Object.entries(sizes)) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), skin)
    mesh.name = name
    group.add(mesh)
  }
  group.add(square('iron', [0.5, 0.5, 1, 1], skin), square('planks', [0, 0, 1, 1], deck))
  return group
}

describe('the deck boards in their photograph', () => {
  it('keeps every board inside one photographed board, clear of the seams', () => {
    for (let i = 0; i < 60; i++) {
      const { board } = boardPick(i)
      for (const across of [0, 0.5, 1]) {
        const [u] = boardUv(i, across, 0)
        expect(u).toBeGreaterThan(board / 5 + 0.01)
        expect(u).toBeLessThan((board + 1) / 5 - 0.01)
      }
    }
  })

  it('puts the photographed nail heads on the two beams, whichever way round a board lies', () => {
    for (let i = 0; i < 20; i++) {
      for (const x of [-0.95, 0.95]) {
        const [, v] = boardUv(i, 0.5, x)
        expect(((v % 1) + 1) % 1).toBeCloseTo(0.146, 5)
      }
    }
  })

  it('deals the photographed boards out unevenly, so no pattern shows', () => {
    const picks = Array.from({ length: 40 }, (_, i) => boardPick(i))
    expect(new Set(picks.map((p) => p.board)).size).toBe(5)
    expect(new Set(picks.map((p) => p.flip)).size).toBe(2)
    expect(picks.some((p, i) => i > 0 && p.board === picks[i - 1].board && p.flip === picks[i - 1].flip)).toBe(false)
  })

  it('unwraps the whole deck that way', () => {
    const g = plankGeometry()
    const { uv, position } = g.attributes
    expect(uv.count).toBe(position.count)
    expect(position.count % plankParts().length).toBe(0)
    for (let i = 0; i < uv.count; i += 7) {
      expect(uv.getX(i)).toBeGreaterThan(0)
      expect(uv.getX(i)).toBeLessThan(1)
    }
  })
})

describe('what stands on the pier, scanned', () => {
  it('reads a corner of the shared picture from a square and moves an unwrapping into it', () => {
    const corner = cornerOf(square('iron', [0.5, 0.25, 1, 0.75], new THREE.MeshStandardMaterial()).geometry)
    expect(corner).toEqual([0.5, 0.25, 1, 0.75])
    const drum = intoCorner(new THREE.CylinderGeometry(1, 1, 1, 8), corner)
    const [u0, v0, u1, v1] = cornerOf(drum)
    expect(u0).toBeGreaterThanOrEqual(0.5)
    expect(u1).toBeLessThanOrEqual(1)
    expect(v0).toBeGreaterThanOrEqual(0.25)
    expect(v1).toBeLessThanOrEqual(0.75)
  })

  it('stands the barrel and the chest where the pier stops a walker', () => {
    expect(SOLIDS.some((s) => s.x === BARREL[0] && s.z === BARREL[2] && (s.r ?? 0) >= 0.37 * 0.8)).toBe(true)
    const box = SOLIDS.find((s) => s.x === CARGO[0] && s.z === CARGO[2])
    const chest = STANDING.find((s) => s.shape === 'chest')
    expect(box?.w).toBeDefined()
    // The chest lies along the pier: its length is across the collider's depth
    expect(Math.abs((chest?.at[0] ?? 0) - CARGO[0]) + 0.21).toBeLessThanOrEqual((box?.w ?? 0) / 2 + 0.01)
    expect(0.41).toBeLessThanOrEqual((box?.d ?? 0) / 2)
  })

  it('joins the scans and the two bollards into one geometry that stands on the boards', () => {
    const g = propsGeometry(fakePier())
    expect(Object.keys(g.attributes).sort()).toEqual(['normal', 'position', 'uv'])
    g.computeBoundingBox()
    const box = g.boundingBox as THREE.Box3
    expect(box.min.y).toBeCloseTo(TOP - 0.005, 3)
    // The gulls land on a bollard's head: it has to be where the boat is tied, 0.6 m over the boards
    const { position, uv } = g.attributes
    for (const { x, z } of MOORINGS) {
      let top = -Infinity
      for (let i = 0; i < position.count; i++) {
        if (Math.hypot(position.getX(i) - x, position.getZ(i) - z) > 0.2) continue
        top = Math.max(top, position.getY(i))
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0.5)
        expect(uv.getY(i)).toBeGreaterThanOrEqual(0.5)
      }
      expect(top).toBeCloseTo(TOP + 0.6, 3)
    }
  })

  it('finds the planks picture', () => {
    expect(planksPicture(fakePier())).toBeInstanceOf(THREE.Texture)
  })
})

describe('the rowing boat, scanned', () => {
  const scan = () => {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.79, LENGTH).translate(0, 0.395, 0), new THREE.MeshStandardMaterial())
    hull.geometry.attributes.position.setZ(0, 9)
    return new THREE.Group().add(hull)
  }

  it('floats at its waterline, bow to the north, with the lantern and the coil aboard', () => {
    const g = boatGeometry(scan(), KEEL, fittingParts())
    g.computeBoundingBox()
    const box = g.boundingBox as THREE.Box3
    expect(box.min.y).toBeCloseTo(-KEEL, 5)
    // The scan's nose points to +z; the boat's bow is to -z
    expect(box.min.z).toBeCloseTo(-9, 5)
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
  })

  it('marks what is made in code so that it keeps its own colours', () => {
    const fittings = fittingParts()
    const g = boatGeometry(scan(), KEEL, fittings)
    const { uv, color } = g.attributes
    let own = 0
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) < -0.5) own++
      else expect(color.getX(i)).toBe(1)
    }
    expect(own).toBeGreaterThan(fittings.length * 3)
    expect(own).toBeLessThan(uv.count)
  })

  it('keeps the lantern and the lines on the boat', () => {
    expect(Math.abs(BOW_LANTERN[2])).toBeLessThan(LENGTH / 2)
    expect(BOW_LANTERN[1]).toBeGreaterThan(0.4)
    expect(BOW_CLEAT[2]).toBeCloseTo(-LENGTH / 2, 0)
    expect(STERN_CLEAT[2]).toBeCloseTo(LENGTH / 2, 0)
  })
})
