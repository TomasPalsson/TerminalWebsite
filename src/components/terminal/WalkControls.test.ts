import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { clampToRoom, findNearExhibit } from './WalkControls'
import { ROOM, DESK_BOUNDS, buildExhibits, OBSTACLES } from './exhibits'

describe('clampToRoom', () => {
  it('keeps the player inside the walls and at eye height', () => {
    const p = new THREE.Vector3(-10, 5, 10)
    clampToRoom(p, new THREE.Vector3(0, 0, 3))
    expect(p.x).toBeGreaterThan(ROOM.minX)
    expect(p.z).toBeLessThan(ROOM.maxZ)
    expect(p.y).toBeCloseTo(ROOM.floorY + 1.55)
  })

  it('stops the player walking into the desk from the front', () => {
    const previous = new THREE.Vector3(0, 0, DESK_BOUNDS.maxZ + 0.05)
    const p = new THREE.Vector3(0, 0, DESK_BOUNDS.maxZ - 0.05)
    clampToRoom(p, previous)
    expect(p.z).toBe(previous.z)
  })

  it('lets the player slide along the desk edge', () => {
    const previous = new THREE.Vector3(0.2, 0, DESK_BOUNDS.maxZ + 0.05)
    const p = new THREE.Vector3(0.4, 0, DESK_BOUNDS.maxZ - 0.02)
    clampToRoom(p, previous)
    expect(p.x).toBe(0.4)
    expect(p.z).toBe(previous.z)
  })
})

describe('furniture', () => {
  it('stops the player walking into every obstacle from the side they came from', () => {
    OBSTACLES.forEach((box) => {
      const midX = (Math.max(box.minX, ROOM.minX + 0.3) + Math.min(box.maxX, ROOM.maxX - 0.3)) / 2
      const previous = new THREE.Vector3(midX, 0, box.maxZ + 0.02)
      const p = new THREE.Vector3(midX, 0, box.maxZ - 0.05)
      clampToRoom(p, previous)
      expect(p.z).toBe(previous.z)
    })
  })
})

describe('findNearExhibit at the window', () => {
  it('finds the window from beside the desk, where its centre is out of reach', () => {
    const position = new THREE.Vector3(1.8, 0.7, 0.4)
    expect(findNearExhibit(buildExhibits(null), position, new THREE.Vector3(0, 0, -1))).toBe('window')
  })
})

describe('findNearExhibit with one thing above another', () => {
  it('goes by whether the player looks up or straight ahead', () => {
    const [clock] = buildExhibits(null).filter((e) => e.id === 'clock')
    const below = { ...clock, id: 'below', position: [clock.position[0], 0.8, clock.position[2]] as [number, number, number] }
    const position = new THREE.Vector3(clock.position[0], 0.7, 0.4)
    const ahead = new THREE.Vector3(0, 0, -1)
    expect(findNearExhibit([clock, below], position, ahead, 0)).toBe('below')
    expect(findNearExhibit([clock, below], position, ahead, 0.6)).toBe('clock')
  })
})

describe('findNearExhibit', () => {
  const sign = buildExhibits(null).find((e) => e.id === 'sign')!
  const exhibits = [sign]

  it('finds the exhibit the player is facing within reach', () => {
    const position = new THREE.Vector3(sign.position[0], 0.7, sign.position[2] + 1.5)
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, -1))).toBe('sign')
  })

  it('ignores exhibits behind the player', () => {
    const position = new THREE.Vector3(sign.position[0], 0.7, sign.position[2] + 1.5)
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, 1))).toBeNull()
  })

  it('ignores exhibits that are only in the corner of the eye', () => {
    const position = new THREE.Vector3(sign.position[0] + 1.2, 0.7, sign.position[2] + 1.2)
    // Looking straight ahead (-z) while the sign sits 45° off to the left
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, -1))).toBeNull()
    // Turn toward it and it is picked up
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(-0.7071, 0, -0.7071))).toBe('sign')
  })

  it('ignores exhibits that are too far away', () => {
    const position = new THREE.Vector3(sign.position[0], 0.7, sign.position[2] + 4)
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, -1))).toBeNull()
  })
})

describe('findNearExhibit with desk residents', () => {
  it('picks the centred thing over a closer one off to the side', () => {
    const exhibits = buildExhibits(null)
    const sign = exhibits.find((e) => e.id === 'sign')!
    const position = new THREE.Vector3(sign.position[0], 0.7, sign.position[2] + 1.5)
    // The duck is nearer but ~40° off-axis; the sign is dead ahead, above the cat
    const up = Math.atan2(sign.position[1] - position.y, 1.5)
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, -1), up)).toBe('sign')
    expect(findNearExhibit(exhibits, position, new THREE.Vector3(0, 0, -1), 0)).toBe('cat')
  })

  it('offers the window to someone looking out over the cat', () => {
    const position = new THREE.Vector3(0, 0.69, 1.1)
    const at = (pitch: number) => findNearExhibit(buildExhibits(null), position, new THREE.Vector3(0, 0, -1), pitch)
    expect([at(-0.05), at(0.3), at(0.6)]).toEqual(['cat', 'window', 'sign'])
  })
})
