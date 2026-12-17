import { describe, expect, it } from 'vitest'
import { OUTDOOR_SHOTS, SHOTS, SHOT_SECONDS, frameAt, roomShots, shotsFor } from './film'
import { ROOM } from './exhibits'
import { SEA_LEVEL, groundAt } from './world/terrain'

describe('film', () => {
  it('starts and ends every shot in black and shows the middle of it', () => {
    expect(frameAt(SHOTS, 0)?.black).toBe(1)
    expect(frameAt(SHOTS, SHOT_SECONDS / 2)?.black).toBe(0)
    expect(frameAt(SHOTS, SHOT_SECONDS - 0.001)?.black).toBeGreaterThan(0.99)
  })

  it('plays the shots in order and then is over', () => {
    expect(SHOTS.map((_, i) => frameAt(SHOTS, (i + 0.5) * SHOT_SECONDS)?.shot.id)).toEqual(SHOTS.map((s) => s.id))
    expect(frameAt(SHOTS, SHOTS.length * SHOT_SECONDS)).toBeNull()
  })

  it('never puts the camera through a wall', () => {
    SHOTS.flatMap((s) => [s.from, s.to]).forEach(([x, y, z]) => {
      expect(x).toBeGreaterThan(ROOM.minX)
      expect(x).toBeLessThan(ROOM.maxX)
      expect(y).toBeGreaterThan(ROOM.floorY)
      expect(y).toBeLessThan(ROOM.ceilingY)
      expect(z).toBeGreaterThan(ROOM.minZ)
      expect(z).toBeLessThan(ROOM.maxZ)
    })
  })

  it('holds the camera still when asked to', () => {
    expect(frameAt(SHOTS, 1, true)?.position).toEqual(frameAt(SHOTS, 4, true)?.position)
  })

  it('keeps the camera above the ground and the sea outdoors', () => {
    OUTDOOR_SHOTS.forEach(({ id, from, to }) => {
      for (let k = 0; k <= 1; k += 0.1) {
        const [x, y, z] = from.map((v, i) => v + (to[i] - v) * k)
        expect(y, id).toBeGreaterThan(Math.max(SEA_LEVEL, groundAt(x, z)) + 0.4)
      }
    })
  })

  it('goes outside for the second half of the music, which is exactly as long', () => {
    const order = shotsFor(false).map((s) => s.place ?? 'room')
    expect(order.indexOf('world')).toBe(10)
    expect(order.lastIndexOf('room')).toBe(9)
    // 40 bars of 3.25 s (scripts/score/score.mjs)
    expect(shotsFor(false).length * SHOT_SECONDS).toBe(40 * 3.25)
  })

  it('leaves out the wall that phones do not have', () => {
    expect(roomShots(true).every((s) => !s.desktop)).toBe(true)
    expect(roomShots(true).length).toBeLessThan(roomShots(false).length)
  })
})
