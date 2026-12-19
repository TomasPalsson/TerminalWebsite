import type * as THREE from 'three'

type Program = { isReady(): boolean } | undefined
type Renderer = Pick<THREE.WebGLRenderer, 'compile' | 'properties'>

const POLL_MS = 16

/**
 * Like `renderer.compileAsync`, but it always settles. three's version throws inside its own timer when a material
 * is disposed while its shader compiles (its program is gone), so the promise never resolves and the door never
 * opens. Here a disposed material counts as ready, and `maxMs` caps the wait: a slow driver costs a stutter, not the
 * whole world.
 */
export function shadersReady(gl: Renderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.Scene, maxMs = 6000) {
  const waiting = gl.compile(scene, camera, target)
  const started = performance.now()
  return new Promise<void>((resolve) => {
    const check = () => {
      for (const material of waiting) {
        const program = (gl.properties.get(material) as { currentProgram?: Program }).currentProgram
        if (!program || program.isReady()) waiting.delete(material)
      }
      if (waiting.size === 0 || performance.now() - started > maxMs) resolve()
      else setTimeout(check, POLL_MS)
    }
    check()
  })
}
