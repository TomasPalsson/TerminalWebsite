import * as THREE from 'three'
import { sceneStore } from '../sceneStore'
import { FADE_SECONDS, travel } from '../world/place'
import { GATE, arenaPose } from './gate'
import { entry } from './pilot'

/** Fetched while the screen fades, so the arena is there when it comes back */
export const loadArena = () => import('./Arena')

/** After the switch the screen stays black this long, which hides the first frames of building */
const SETTLE_MS = 300

/** The room's camera, handed over by whatever lives in the canvas (Portal) */
let camera: THREE.PerspectiveCamera | null = null
export const setArenaCamera = (c: THREE.Camera | null) => {
  camera = c as THREE.PerspectiveCamera | null
}

const saved = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: 42 }
/** A switch is under way: a second call must not start another */
let switching = false

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

/** Waits for the door's fade to finish */
async function untilStill() {
  while (sceneStore.getState().travelling) await sleep(50)
}

const stopPointerLock = () => {
  if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock()
}

/**
 * Walked through the portal: no fade, no lost mouse. The arena starts where the step landed, and on leaving the
 * player is set back a pace in front of the portal, facing out, so they do not fall straight back in.
 */
export function stepThrough(camera: THREE.PerspectiveCamera) {
  if (switching || sceneStore.getState().arena) return
  entry.pose = arenaPose(camera)
  saved.position.set(GATE.x + 1.3, camera.position.y, GATE.z)
  saved.quaternion.setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0, 'YXZ'))
  saved.fov = camera.fov
  sceneStore.setState({ arena: true, walk: false, focusedExhibit: null, film: false, game: false })
}

/** Goes dark, jacks in. Whatever else was on (rocket, film, television, the world outside) is put away first. */
export async function enterArena() {
  if (switching || sceneStore.getState().arena) return
  switching = true
  try {
    await untilStill()
    if (sceneStore.getState().place === 'world') {
      void travel('room')
      await untilStill()
    }
    sceneStore.setState({ travelling: true, focusedExhibit: null, voyage: null, voyageCaption: null, film: false, game: false, sledging: false, map: false })
    await Promise.all([loadArena(), sleep(FADE_SECONDS * 1000)])
    if (camera) {
      saved.position.copy(camera.position)
      saved.quaternion.copy(camera.quaternion)
      saved.fov = camera.fov
    }
    stopPointerLock()
    sceneStore.setState({ arena: true, walk: false, film: false, game: false })
    await sleep(SETTLE_MS)
    sceneStore.setState({ travelling: false })
  } finally {
    switching = false
  }
}

/** Back to the room, standing where the player left it */
export async function leaveArena() {
  if (switching || !sceneStore.getState().arena) return
  switching = true
  try {
    stopPointerLock()
    sceneStore.setState({ travelling: true })
    await sleep(FADE_SECONDS * 1000)
    if (camera) {
      camera.position.copy(saved.position)
      camera.quaternion.copy(saved.quaternion)
      camera.fov = saved.fov
      camera.updateProjectionMatrix()
    }
    sceneStore.setState({ arena: false })
    await sleep(SETTLE_MS)
    sceneStore.setState({ travelling: false })
  } finally {
    switching = false
  }
}
