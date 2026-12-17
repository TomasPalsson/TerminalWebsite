import { beforeEach, describe, expect, it } from 'vitest'
import { sceneStore } from './sceneStore'

describe('playing the film', () => {
  beforeEach(() => sceneStore.resetForTests())

  it('takes the camera from walking and from an open card', () => {
    sceneStore.setState({ walk: true, focusedExhibit: 'cat' })
    sceneStore.playFilm()
    expect(sceneStore.getState()).toMatchObject({ film: true, walk: false, focusedExhibit: null })
  })

  it('ends when the camera is sent anywhere else', () => {
    sceneStore.playFilm()
    sceneStore.setCamera('default')
    expect(sceneStore.getState().film).toBe(false)
    sceneStore.playFilm()
    sceneStore.flyTo({ position: [0, 1, 1], target: [0, 0, 0] })
    expect(sceneStore.getState().film).toBe(false)
  })
})
