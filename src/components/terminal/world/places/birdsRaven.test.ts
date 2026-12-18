import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { groundAt } from '../terrain'
import { Raven } from './birdsRaven'
import type { Roost } from './birdsPerches'

vi.mock('./birdsSound', () => ({ croak: () => undefined }))

const snow = (x: number, z: number): Roost => ({ x, y: groundAt(x, z), z, face: 0.3, room: 0.7 })
/** Two places on the snow and a gable a good way off */
const ROOSTS: Roost[] = [snow(30, 14), snow(45, 30), { x: 38, y: groundAt(38, 22) + 3, z: 22, face: -1.5, room: 0 }]
const NAMES = ['stand', 'caw', 'peck', 'look', 'takeoff', 'flap', 'glide', 'land']
const FAR = new THREE.Vector3(0, 2, 90)

function raven(at: number) {
  const scene = new THREE.Group()
  const clips = NAMES.map((name) => new THREE.AnimationClip(name, 0.7, []))
  const state = { aloft: false }
  const bird = new Raven({ scene, animations: clips }, clips, ROOSTS, at, () => 0.5, { aloft: (up) => void (state.aloft = up), landed: () => undefined })
  return { bird, state }
}

/** Walks up to the bird so that it goes, and gives back the seconds run so far */
function scare(bird: Raven) {
  const p = bird.root.position
  expect(bird.frame(1 / 60, 0, new THREE.Vector3(p.x + 1, p.y + 1.6, p.z), 1)).toBe(true)
}

describe('a raven going up and coming down', () => {
  it('sinks on its legs where it stands, runs two hops over the snow, and only then climbs', () => {
    const { bird } = raven(0)
    const p = bird.root.position
    const [x0, y0, z0] = [p.x, p.y, p.z]
    scare(bird)
    const sunk: number[] = []
    for (let i = 0; i < 11; i++) {
      bird.frame(1 / 60, 0, FAR, 1)
      sunk.push(y0 - p.y)
      expect(Math.hypot(p.x - x0, p.z - z0)).toBeLessThan(1e-6)
      expect(bird.actor.playing).not.toBe('takeoff')
    }
    expect(Math.max(...sunk)).toBeGreaterThan(0.02)
    expect(bird.root.rotation.x).toBeGreaterThan(0.2)
    // The run: never higher than a hop, and down on the snow again between the two
    const heights: number[] = []
    for (let i = 0; i < 26; i++) {
      bird.frame(1 / 60, 0, FAR, 1)
      heights.push(p.y - groundAt(p.x, p.z))
    }
    expect(bird.actor.playing).toBe('takeoff')
    expect(Math.max(...heights.slice(0, 18))).toBeLessThan(0.08)
    expect(Math.max(...heights.slice(4, 12))).toBeGreaterThan(0.02)
    expect(Math.min(...heights.slice(12, 18))).toBeLessThan(0.015)
    expect(Math.hypot(p.x - x0, p.z - z0)).toBeGreaterThan(0.05)
    for (let i = 0; i < 90; i++) bird.frame(1 / 60, 0, FAR, 1)
    expect(p.y - groundAt(p.x, p.z)).toBeGreaterThan(0.5)
  })

  it('goes straight up off a gable, with no run where there is nowhere to run', () => {
    const { bird } = raven(2)
    const p = bird.root.position
    scare(bird)
    let last = p.y
    for (let i = 0; i < 60; i++) {
      bird.frame(1 / 60, 0, FAR, 1)
      expect(Math.abs(p.y - last)).toBeLessThan(0.03)
      last = p.y
    }
  })

  it('rears back to brake as it comes in, is still putting its wings away when its feet are down, and does not jump', () => {
    const { bird, state } = raven(0)
    const p = bird.root.position
    scare(bird)
    let [reared, steps, before] = [0, 0, p.clone()]
    while (state.aloft && steps++ < 3000) {
      before = p.clone()
      bird.frame(1 / 60, 0, FAR, 1)
      reared = Math.min(reared, bird.root.rotation.x)
    }
    expect(state.aloft).toBe(false)
    expect(reared).toBeLessThan(-0.3)
    expect(p.distanceTo(before)).toBeLessThan(0.02)
    expect(bird.root.rotation.x).toBe(0)
    expect(bird.actor.playing).toBe('land')
    expect(bird.actor.progress).toBeLessThan(0.9)
  })
})
