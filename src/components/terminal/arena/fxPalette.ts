/**
 * The arena's colours for effects (linear, over-bright so bloom picks them up). Each kind bursts in a main colour
 * with a different accent, and the accent shifts with the kill streak so the screen gets hotter as the run does.
 */
export type Rgb = [number, number, number]

export const GOLD: Rgb = [1.9, 1.3, 0.25]
export const GREEN: Rgb = [0.3, 1.7, 0.7]
export const WHITE: Rgb = [1.6, 1.6, 1.6]
export const RED: Rgb = [1.9, 0.25, 0.2]
export const CYAN: Rgb = [0.4, 1.6, 1.8]
const MAGENTA: Rgb = [1.8, 0.3, 1.6]
const ORANGE: Rgb = [1.9, 0.7, 0.15]
const LIME: Rgb = [0.9, 1.9, 0.2]
const BLUE: Rgb = [0.3, 0.6, 2.0]

/** Main colour and a contrasting accent for each enemy kind's death burst */
export const KIND_PALETTE: Record<string, { main: Rgb; accent: Rgb }> = {
  bug: { main: [1.8, 0.25, 0.2], accent: ORANGE },
  virus: { main: MAGENTA, accent: CYAN },
  leak: { main: CYAN, accent: LIME },
  daemon: { main: ORANGE, accent: RED },
  worm: { main: LIME, accent: GOLD },
  spammer: { main: [1.9, 1.7, 0.4], accent: MAGENTA },
  locker: { main: BLUE, accent: GOLD },
  boss: { main: RED, accent: GOLD },
}

/** Streak ladder: green, cyan, blue, magenta, orange, gold, white-hot; one step per 25 kills */
const LADDER: Rgb[] = [GREEN, CYAN, BLUE, MAGENTA, ORANGE, GOLD, WHITE]
export const streakTint = (n: number): Rgb => LADDER[Math.min(LADDER.length - 1, Math.floor(n / 25))]

/** The same ladder as a CSS hue (degrees) for the screen pop */
const HUES = [150, 185, 220, 300, 30, 45, 60]
export const streakHue = (n: number) => HUES[Math.min(HUES.length - 1, Math.floor(n / 25))]
