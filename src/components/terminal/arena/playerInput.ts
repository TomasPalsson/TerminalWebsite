import { actions, arenaStore } from './arenaStore'
import { noKeys } from './playerMove'
import { pilot } from './pilot'
import { relock } from './hudCore'

/** Radians of turn per pixel of mouse travel, and how far up or down you may look */
const LOOK = 0.0022
const PITCH_MAX = 1.45

/** Everything the keyboard and mouse say right now; PlayerRig reads it each frame */
export const input = {
  keys: noKeys(),
  yaw: 0,
  pitch: 0,
  /** Mouse pixels since the frame last looked, for the gun's sway */
  dx: 0,
  dy: 0,
  mouseHeld: false,
}

const MOVE_CODES: Record<string, 'fwd' | 'back' | 'left' | 'right'> = {
  KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
}

/** Cards or the end screen are up: the run is waiting on a choice, not on you */
export const blocked = () => {
  const h = arenaStore.get()
  return !!h.choices || !!h.over || !!h.shop
}

function onKey(e: KeyboardEvent, down: boolean) {
  // Browser and OS shortcuts (reload, devtools, copy) are not ours
  if (e.ctrlKey || e.metaKey || e.altKey || /^F\d+$/.test(e.code)) return
  // The site's terminal listens on window too: game keys must never reach it
  e.stopImmediatePropagation()
  e.preventDefault()
  const dir = MOVE_CODES[e.code]
  if (dir) input.keys[dir] = down
  if (!down || e.repeat) return
  if (e.code === 'Space') input.keys.jump = true
  else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.keys.dash = true
  else if (e.code === 'KeyQ' || e.code === 'Escape') actions.quit()
  else if (e.code === 'KeyR' && arenaStore.get().over) actions.retry()
  else if (arenaStore.get().choices) {
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code)
    if (n && n[1] === '4') actions.reroll()
    else if (n) {
      actions.choose(Number(n[1]) - 1)
      // The cards freed the mouse; a key press counts as the gesture the browser needs to take it back
      relock()
    }
  }
}

/** Mouse look, the trigger and pointer lock on `canvas`; returns the undo */
function attachMouse(canvas: HTMLCanvasElement): () => void {
  // Some browsers (and automated ones) refuse the lock: then play goes on unlocked, the mouse still turns the view
  let unlocked = false
  const refused = () => {
    unlocked = true
    pilot.locked = true
    // Nothing else announces it: tell whoever watches the lock (the HUD's hint)
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  const lockChange = () => {
    pilot.locked = unlocked || document.pointerLockElement === canvas
    if (!pilot.locked) input.mouseHeld = false
  }
  const mouseDown = (e: MouseEvent) => {
    if (pilot.locked) {
      if (e.button === 0) input.mouseHeld = true
      return
    }
    try {
      Promise.resolve(canvas.requestPointerLock?.()).catch(refused)
    } catch {
      refused()
    }
  }
  const mouseUp = (e: MouseEvent) => {
    if (e.button === 0) input.mouseHeld = false
  }
  const mouseMove = (e: MouseEvent) => {
    if (!pilot.locked || blocked()) return
    input.yaw -= e.movementX * LOOK
    input.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, input.pitch - e.movementY * LOOK))
    input.dx += e.movementX
    input.dy += e.movementY
  }
  window.addEventListener('mouseup', mouseUp)
  window.addEventListener('mousemove', mouseMove)
  canvas.addEventListener('mousedown', mouseDown)
  document.addEventListener('pointerlockchange', lockChange)
  document.addEventListener('pointerlockerror', refused)
  // Walked in through the portal with the mouse already held: keep it
  lockChange()
  return () => {
    window.removeEventListener('mouseup', mouseUp)
    window.removeEventListener('mousemove', mouseMove)
    canvas.removeEventListener('mousedown', mouseDown)
    document.removeEventListener('pointerlockchange', lockChange)
    document.removeEventListener('pointerlockerror', refused)
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }
}

/** Wires keyboard, mouse and pointer lock to `canvas`; returns the undo */
export function attachInput(canvas: HTMLCanvasElement): () => void {
  input.yaw = 0
  input.pitch = 0
  input.mouseHeld = false
  Object.assign(input.keys, noKeys())
  const down = (e: KeyboardEvent) => onKey(e, true)
  const up = (e: KeyboardEvent) => onKey(e, false)
  const blur = () => {
    Object.assign(input.keys, noKeys())
    input.mouseHeld = false
  }
  window.addEventListener('keydown', down, true)
  window.addEventListener('keyup', up, true)
  window.addEventListener('blur', blur)
  const detachMouse = attachMouse(canvas)
  return () => {
    window.removeEventListener('keydown', down, true)
    window.removeEventListener('keyup', up, true)
    window.removeEventListener('blur', blur)
    detachMouse()
    pilot.locked = false
    pilot.firing = false
  }
}
