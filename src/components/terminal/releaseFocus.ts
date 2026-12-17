import type React from 'react'

/** After a mouse click a button must not keep focus, or the next Enter typed into the terminal presses it again */
export const releaseFocus = (e: React.MouseEvent) => {
  // detail is 0 for keyboard-triggered clicks; those users still need to see where they are
  if (e.detail > 0) (e.target as HTMLElement).closest('button')?.blur()
}
