import type { RootState } from '@react-three/fiber'
import * as THREE from 'three'
import { QUALITY } from '../quality'
import { sceneStore } from '../sceneStore'
import { coverPlaces, type Scans } from './scans'

/** Any target will do: shaders drawn into one differ from those drawn straight to the screen */
const offscreen = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })

/** Does something to the renderer as if it were drawing the way the world will be drawn */
function asDrawn<T>(gl: THREE.WebGLRenderer, work: () => T): T {
  const { postprocessing } = QUALITY[sceneStore.getState().quality]
  const target = postprocessing && sceneStore.getState().effects ? offscreen() : null
  const before = gl.getRenderTarget()
  gl.setRenderTarget(target)
  const done = work()
  gl.setRenderTarget(before)
  target?.dispose()
  return done
}

/**
 * Readies a part of the world in the dark. Left to the first picture, the driver would compile the shaders one at a
 * time; asked for all at once, it works on them side by side.
 */
export function compileInDark({ gl, scene, camera }: RootState, part: THREE.Object3D): Promise<unknown> {
  return asDrawn(gl, () => gl.compileAsync(part, camera, scene)).catch(() => {})
}

/**
 * The night as a shader sees it, with everything on the stage but one piece: the same fog and glow of the sky as the
 * scene, the world's own lights, and none of the room's, which are still on while the world is built behind the door.
 */
function nightWithout(scene: THREE.Scene, stage: THREE.Object3D, piece: THREE.Object3D): THREE.Scene {
  const night = new THREE.Scene()
  night.fog = scene.fog
  night.environment = scene.environment
  night.environmentIntensity = scene.environmentIntensity
  night.environmentRotation.copy(scene.environmentRotation)
  // Looked through, not adopted: the pieces keep their own parent
  night.children = stage.children.filter((child) => child !== piece)
  return night
}

/**
 * Has the shaders of one piece compiled while the world is still asleep behind the door, so that the curtain finds
 * them done. Only a head start: whatever differs by then is compiled again when the curtain rises.
 */
export function warmPiece({ gl, scene, camera }: RootState, stage: THREE.Object3D, piece: THREE.Object3D, scans: Scans) {
  coverPlaces(stage, scans)
  const night = nightWithout(scene, stage, piece)
  asDrawn(gl, () => gl.compile(piece, camera, night))
}
