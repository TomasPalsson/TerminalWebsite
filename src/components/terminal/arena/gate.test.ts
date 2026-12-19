import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { ARENA_GATE_Z, GATE, arenaPose } from './gate'

describe('gate', () => {
  it('maps a room camera in front of the portal, facing it, onto the arena start facing -z', () => {
    const cam = new THREE.PerspectiveCamera(60)
    cam.position.set(GATE.x + 0.35, 0.7, GATE.z + 0.2)
    cam.rotation.set(0, Math.PI / 2, 0, 'YXZ') // looking -x, at the portal
    cam.updateMatrixWorld()
    const p = arenaPose(cam)
    expect(p.z).toBeCloseTo(ARENA_GATE_Z + 0.35)
    expect(p.x).toBeCloseTo(-0.2)
    expect(p.yaw).toBeCloseTo(0)
  })
})
