/** Key presses that turn `previous` into `next`, assuming the cursor sits at the end */
export function keysBetween(previous: string, next: string): string[] {
  let shared = 0
  while (shared < previous.length && previous[shared] === next[shared]) shared++
  return [...Array<string>(previous.length - shared).fill('Backspace'), ...next.slice(shared)]
}

/** Presses a key on the page, the way the terminal expects a physical keyboard to */
export const pressKey = (key: string) =>
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
