import { createContext } from 'react'
import { sceneStore, type Place } from '../sceneStore'
import { preloadCreatures } from './creatures/models'
import { preloadScans } from './scans'
import { wantWorld } from './staging'

/** Which of the two a component stands in, so things outside cannot be touched from indoors */
export const PlaceContext = createContext<Place>('room')

/** Seconds the screen takes to go black, and to come back */
export const FADE_SECONDS = 0.45

/**
 * Loads the world's code, pictures and animals, and has it built out of sight (see Backstage); asked for as soon as
 * somebody gets up to walk
 */
export const loadWorld = () => {
  preloadCreatures()
  preloadScans()
  wantWorld()
  return import('./World')
}

/** Where to put the walker next: coming through the door, or outdoors back where they left off */
export const arrival: { resume: { x: number; z: number; yaw: number } | null; throughDoor: boolean } = { resume: null, throughDoor: false }

/** Goes through the door, in the dark. Coming home, `walk` says whether to keep walking or sit down. */
export async function travel(place: Place, walk = true) {
  const now = sceneStore.getState()
  if (now.travelling) return
  if (now.place === place) {
    if (walk && !now.walk) sceneStore.setState({ walk: true })
    return
  }
  sceneStore.setState({ travelling: true, focusedExhibit: null })
  await Promise.all([place === 'world' ? loadWorld() : null, new Promise((done) => setTimeout(done, FADE_SECONDS * 1000))])
  sceneStore.setState({ place, walk, film: false, game: false, sledging: false, map: false, ...(place === 'room' ? { storm: false } : {}) })
  if (!walk) sceneStore.setCamera('default')
  // Indoors is already built; outdoors says itself when it has been drawn (see World)
  if (place === 'room') setTimeout(arrived, 350)
}

export const arrived = () => sceneStore.setState({ travelling: false })

/** Through the door, whichever way it leads */
export function takeDoor() {
  arrival.resume = null
  arrival.throughDoor = true
  void travel(sceneStore.getState().place === 'room' ? 'world' : 'room')
}
