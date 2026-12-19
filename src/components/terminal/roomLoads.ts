import { sceneStore } from './sceneStore'

/**
 * The room's models load one after another (each waits in its Suspense for the one before), so on a slow line the last
 * of them were still coming during the first minute outdoors, in the way of the world's own models and recordings.
 * A room model whose download has not begun by the time the walker steps out waits until they are back indoors; one
 * already on its way, or already here, is never held back, so the room looks as it did when they left.
 */
const started = new Set<string>()

/** Settles when the walker is next indoors; one promise for all the models waiting */
let back: Promise<void> | null = null

function backIndoors(): Promise<void> {
  back ??= new Promise<void>((resolve) => {
    const stop = sceneStore.subscribe(() => {
      if (sceneStore.getState().place === 'world') return
      stop()
      back = null
      resolve()
    })
  })
  return back
}

/** Null when the model at `path` may load now (and it is counted as begun); else what to wait for */
export function roomLoadWait(path: string): Promise<void> | null {
  if (started.has(path)) return null
  if (sceneStore.getState().place === 'world') return backIndoors()
  started.add(path)
  return null
}

/** Forgets what has begun (for tests) */
export function forgetRoomLoads() {
  started.clear()
}
