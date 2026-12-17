import type { StrandKind } from './pierStrand'

/** The three lines of the pier, drawn as one mesh: the boat's bow and stern ropes, and the fishing line */
export const BOW_LINE = 0
export const STERN_LINE = 1
export const LINE = 2
export const LINE_KINDS: StrandKind[] = [
  { radius: 0.019, color: '#8f7d58' },
  { radius: 0.017, color: '#8f7d58' },
  { radius: 0.0035, color: '#a9bcba' },
]
