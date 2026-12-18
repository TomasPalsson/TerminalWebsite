import type * as THREE from 'three'
import { playFx, type RoomFx } from '../../../utils/roomFx'
import { sceneStore, type Place } from '../sceneStore'
import type { Body } from './physics'

/** How a thing moves when touched */
export type Motion = 'hop' | 'wobble' | 'spin' | 'shake' | 'nod' | 'eat'

/** What can be done with a thing in the room */
export type Touch = {
  /** "Mug · take a sip" */
  label: string
  act?: () => void
  fx?: RoomFx
  motion?: Motion
  /** Can be picked up and thrown */
  loose?: boolean
  /** Only where it makes sense: at the desk, or on foot */
  only?: 'desk' | 'walk'
}

/** A touchable thing on stage. `kicks` counts touches, for whoever animates them. */
export type Handle = { touch: Touch; hit: THREE.Object3D; body: Body | null; kicks: number; place: Place }

/** Everything touchable right now, by its hit box; what the crosshair and the physics look through */
export const handles = new Map<THREE.Object3D, Handle>()

export const isReachable = ({ only }: Touch, walk: boolean) => !only || (only === 'walk') === walk

/** Told of every touch by its label (the world's notes listen) */
export const touchHeard = new Set<(label: string) => void>()

export function perform(handle: Handle) {
  const { touch } = handle
  handle.kicks += 1
  if (touch.fx && sceneStore.getState().sound) playFx(touch.fx)
  touch.act?.()
  touchHeard.forEach((heard) => heard(touch.label))
}

/** Names what is under the pointer or crosshair, or clears it if it is still `handle` that is named */
export const point = (label: string) => sceneStore.setState({ pointedAt: label })
export const unpoint = (label?: string) => {
  if (!label || sceneStore.getState().pointedAt === label) sceneStore.setState({ pointedAt: null })
}
