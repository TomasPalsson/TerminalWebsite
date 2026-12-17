import { describe, expect, it } from 'vitest'
import { DESK_TOP_Y, ROOM } from '../exhibits'
import { LOST_SECONDS, grab, knock, makeBody, release, sendHome, stepBody, type Body } from './physics'

const DT = 1 / 60
const run = (b: Body, seconds: number, gravity = true) => {
  for (let i = 0; i < seconds * 60; i++) stepBody(b, DT, gravity)
}
const mug = () => makeBody([0.76, DESK_TOP_Y, 0.48], 0.06)

describe('loose things', () => {
  it('sleep until touched', () => {
    const b = mug()
    run(b, 1)
    expect(b.at).toEqual(b.home)
  })

  it('fall back to the desk, upright, and go to sleep there', () => {
    const b = mug()
    grab(b)
    b.hand = { x: 0.9, y: 0.4, z: 0.5 }
    run(b, 1)
    expect(b.at.y).toBeCloseTo(0.4, 2)
    release(b)
    b.spin.x = 5
    run(b, 6)
    expect(b.asleep).toBe(true)
    expect(b.at.y).toBe(DESK_TOP_Y)
    expect(Math.abs(Math.sin(b.turn.x))).toBeLessThan(0.02)
  })

  it('thrown off the desk land on the floor, inside the room, then come home', () => {
    const b = mug()
    grab(b)
    release(b, { x: 5, y: 2, z: 6 })
    run(b, 4)
    expect(b.at.y).toBe(ROOM.floorY)
    expect(b.at.x).toBeLessThan(ROOM.maxX)
    expect(b.at.z).toBeLessThan(ROOM.maxZ)
    run(b, LOST_SECONDS + 4)
    expect(b.at).toEqual(b.home)
  })

  it('cannot be pushed into the computer from the side', () => {
    const b = mug()
    grab(b)
    b.hand = { x: 0, y: DESK_TOP_Y + 0.02, z: 0.1 }
    run(b, 2)
    expect(b.at.x).toBeGreaterThanOrEqual(0.3)
  })

  it('stand on what they stood on before', () => {
    const plant = makeBody([0.62, DESK_TOP_Y + 0.234, -0.22], 0.08)
    sendHome(plant)
    run(plant, 2)
    expect(plant.at.y).toBeCloseTo(plant.home.y)
  })

  it('float when there is no gravity', () => {
    const b = mug()
    grab(b)
    release(b, { x: 0, y: 0.3, z: 0 })
    run(b, 3, false)
    expect(b.at.y).toBeGreaterThan(DESK_TOP_Y + 0.4)
  })

  it('knock over what they hit, once', () => {
    const [ball, pin] = [mug(), makeBody([0.6, DESK_TOP_Y, 0.48], 0.06)]
    grab(ball)
    release(ball, { x: -3, y: 0, z: 0 })
    ball.at.x = 0.69
    expect(knock(ball, [ball, pin])).toEqual([pin])
    expect(pin.velocity.x).toBeLessThan(-1)
    expect(knock(ball, [ball, pin])).toEqual([])
  })
})
