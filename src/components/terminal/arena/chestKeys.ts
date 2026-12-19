import { useEffect } from 'react'

/**
 * Keys for the chest prompt and the opening ceremony. playerInput.ts listens on window in the capture phase and
 * swallows every key while the arena is up, so a hook-registered listener would never hear E or Space. This one
 * listener is added once, when the module loads (before any arena mounts), so it always runs first.
 */
type Keys = Record<string, () => void>
const active = new Set<Keys>()

if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      for (const keys of active) {
        const fn = keys[e.code]
        if (!fn) continue
        e.preventDefault()
        e.stopImmediatePropagation()
        return fn()
      }
    },
    true,
  )
}

/** Calls `keys[code]` on a key press (by KeyboardEvent.code) while `on`; `keys` must be stable (useMemo) */
export function useChestKeys(on: boolean, keys: Keys) {
  useEffect(() => {
    if (!on) return
    active.add(keys)
    return () => void active.delete(keys)
  }, [on, keys])
}
