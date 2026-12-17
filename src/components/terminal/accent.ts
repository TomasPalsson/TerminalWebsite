import { useSyncExternalStore } from 'react'
import { phosphorColor } from './screenTexture'

const DEFAULT_ACCENT = '#22c55e'

/** Reads the terminal accent from CSS on the client */
const readTerminalColor = () =>
  phosphorColor(getComputedStyle(document.documentElement).getPropertyValue('--terminal').trim() || DEFAULT_ACCENT)

/** The `color` command writes `--terminal` onto <html style>; watch that attribute */
const subscribeTerminalColor = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
  return () => observer.disconnect()
}

/** The live phosphor colour: drives the CRT text, its light, the neon sign and the LED strips */
export const useAccentColor = () => useSyncExternalStore(subscribeTerminalColor, readTerminalColor, () => phosphorColor(DEFAULT_ACCENT))
