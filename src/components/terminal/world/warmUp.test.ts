import { describe, expect, it } from 'vitest'
import type * as THREE from 'three'
import { shadersReady } from './warmUp'

/** A renderer whose materials' programs become ready on cue, or vanish as if disposed */
function fakeRenderer(programs: Map<THREE.Material, { ready: boolean } | undefined>) {
  return {
    compile: () => new Set(programs.keys()),
    properties: {
      get: (m: THREE.Material) => {
        const p = programs.get(m)
        return { currentProgram: p && { isReady: () => p.ready } }
      },
    },
  } as unknown as Parameters<typeof shadersReady>[0]
}

const scene = {} as THREE.Scene
const camera = {} as THREE.Camera
const material = () => ({}) as THREE.Material

describe('shadersReady', () => {
  it('waits until every program is ready', async () => {
    const slow = { ready: false }
    let done = false
    const ready = shadersReady(fakeRenderer(new Map([[material(), slow]])), scene, camera, scene).then(() => {
      done = true
    })
    await new Promise((r) => setTimeout(r, 40))
    expect(done).toBe(false)
    slow.ready = true
    await ready
    expect(done).toBe(true)
  })

  it('treats a material disposed mid-compile as ready instead of hanging', async () => {
    await shadersReady(fakeRenderer(new Map([[material(), undefined]])), scene, camera, scene)
  })

  it('gives up after maxMs on a program that never finishes', async () => {
    const start = performance.now()
    await shadersReady(fakeRenderer(new Map([[material(), { ready: false }]])), scene, camera, scene, 50)
    expect(performance.now() - start).toBeLessThan(500)
  })
})
