import { afterEach, describe, expect, it } from 'vitest'
import { forgetRoomLoads, roomLoadWait } from './roomLoads'
import { sceneStore } from './sceneStore'

describe('room models while the walker is outdoors', () => {
  afterEach(() => {
    sceneStore.setState({ place: 'room' })
    forgetRoomLoads()
  })

  it('loads at once indoors', () => {
    expect(roomLoadWait('/models/sofa.glb')).toBeNull()
  })

  it('never holds back one that had begun before stepping out', () => {
    roomLoadWait('/models/sofa.glb')
    sceneStore.setState({ place: 'world' })
    expect(roomLoadWait('/models/sofa.glb')).toBeNull()
  })

  it('holds back one not yet begun until the walker is back indoors, then lets it load', async () => {
    sceneStore.setState({ place: 'world' })
    const wait = roomLoadWait('/models/chess.glb')
    expect(wait).toBeInstanceOf(Promise)
    expect(roomLoadWait('/models/vase.glb')).toBe(wait)
    let settled = false
    void wait!.then(() => (settled = true))
    await Promise.resolve()
    expect(settled).toBe(false)
    sceneStore.setState({ place: 'room' })
    await wait
    expect(settled).toBe(true)
    expect(roomLoadWait('/models/chess.glb')).toBeNull()
  })
})
