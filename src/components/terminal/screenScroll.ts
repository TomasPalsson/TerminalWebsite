/**
 * Reading back through the terminal. Kept outside React state, like `reactions`: the wheel fires far
 * more often than anything needs to render.
 */
export const screenScroll = { back: 0, hidden: 0, hovered: false }

const listeners = new Set<() => void>()

export const onScreenScroll = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Scrolls by rows (positive = further back); true when there was somewhere to go */
export function scrollScreen(rows: number): boolean {
  const next = Math.min(screenScroll.hidden, Math.max(0, screenScroll.back + rows))
  if (next === screenScroll.back) return false
  screenScroll.back = next
  listeners.forEach((listener) => listener())
  return true
}
