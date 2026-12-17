import { newShow } from './starHillShow'

/** What the telescope and the sky tell each other. There is one star hill, so one of these is enough. */
export const sky = {
  show: newShow(),
  /** Index of the constellation being looked at, -1 for none */
  picked: -1,
  /** Whether the visitor is sitting on the bench; set by the bench, read to turn the head up once */
  lookUp: false,
  /** When the thermos was last poured, in `seconds()`; the mugs steam harder for a while after */
  pouredAt: -999,
}

/** One clock for everything, so a touch and a frame agree on what time it is */
export const seconds = () => performance.now() / 1000
