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

/** Steering on the sledge, from keys or thumb: -1 left … 1 right, and heels in the snow */
export const steering = { turn: 0, brake: false }
