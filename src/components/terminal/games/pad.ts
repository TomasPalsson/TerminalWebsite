import { sceneStore } from '../sceneStore'
import type { Button, GameDef, Input } from './game'
import { televisionView } from './view'

/** The gamepad: written by the overlay, read once a frame by the television */
class Pad {
  private held = new Set<Button>()
  private fresh = new Set<Button>()
  private pointer: Input['pointer'] = null

  press(button: Button, fromPointer = false) {
    if (!this.held.has(button)) this.fresh.add(button)
    this.held.add(button)
    if (!fromPointer) this.pointer = null
  }

  release(button: Button) {
    this.held.delete(button)
  }

  point(x: number, y: number, down: boolean) {
    this.pointer = { x, y, down }
  }

  /** Lets go of everything, as when a game starts or the window loses focus */
  clear() {
    this.held.clear()
    this.fresh.clear()
    this.pointer = null
  }

  read(): Input {
    return { held: this.held, pressed: new Set(this.fresh), pointer: this.pointer }
  }

  /** Forgets presses once a game has had them */
  taken() {
    this.fresh.clear()
  }
}

export const pad = new Pad()

/** What the visitor asked for before the television was listening */
export const request: { current: GameDef | 'menu' | null } = { current: null }

/** Sits down in front of the television, with a game already in or at the menu */
export function sitAtTelevision(game: GameDef | 'menu' = 'menu') {
  pad.clear()
  request.current = game
  sceneStore.playGame(televisionView())
}

export const leaveTelevision = () => sceneStore.setCamera('default')
