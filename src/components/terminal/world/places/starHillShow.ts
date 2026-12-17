/** Whether the constellations are showing: until touched again, or this many seconds */
export const HOLD_SECONDS = 90

export type Show = {
  on: boolean
  /** Time of the last switch, in the clock's seconds */
  at: number
}

export const newShow = (): Show => ({ on: false, at: 0 })

/** The telescope was touched: joins the stars, or lets them go */
export function toggle(show: Show, now: number): boolean {
  show.on = !show.on
  show.at = now
  return show.on
}

/** Call every frame: lets go by itself after the hold. Returns whether they are showing. */
export function tick(show: Show, now: number): boolean {
  if (show.on && now - show.at > HOLD_SECONDS) {
    show.on = false
    show.at = now
  }
  return show.on
}

/** Seconds since the stars began to join, 0 when not showing */
export const drawn = (show: Show, now: number) => (show.on ? Math.max(0, now - show.at) : 0)
