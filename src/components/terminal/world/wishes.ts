import { noteSnowball } from './huntNotesLive'
import { noteThrow } from './huntRecord'

/** Things asked for by a key or a button and done by the world, which may not be loaded where they are asked */
export const wishes = { throws: 0 }

/** F, the right mouse button, or the button on a phone */
export const throwSnowball = () => {
  wishes.throws += 1
  noteThrow()
  noteSnowball()
}

/** A jump asked for by the button on a phone: the feet take it as they take Space (see `useStride`) */
export const jumpWish = { asked: false }
export const jump = () => void (jumpWish.asked = true)

/** R while walking: the start-over button on the screen is pressed (WalkControls keeps every key from the page then) */
const restarts = new Set<() => void>()
export const onRestartKey = (listener: () => void) => {
  restarts.add(listener)
  return () => {
    restarts.delete(listener)
  }
}
export const pressRestart = () => restarts.forEach((listener) => listener())

/** Steering on the sledge, from keys or thumb: -1 left … 1 right, and heels in the snow */
export const steering = { turn: 0, brake: false }
