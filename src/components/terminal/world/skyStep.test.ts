import { afterEach, describe, expect, it } from 'vitest'
import { STEPPING_OUT, SUBSTORM, skyClock, substorm } from './skyLife'
import { auroraUniforms, huntSky, newSkyClock, shapeAurora, skyNow, stepSky } from './skyStep'
import { worldUniforms } from './worldUniforms'

const { onset } = SUBSTORM
const brightness = () => worldUniforms.uAuroraTint.value.r + worldUniforms.uAuroraTint.value.g + worldUniforms.uAuroraTint.value.b

afterEach(() => {
  skyClock.offset = 0
  skyClock.held = null
  huntSky.flare = 0
})

describe('stepping the sky', () => {
  it('starts its own time when somebody steps out, whatever the world\'s clock says', () => {
    const clock = newSkyClock()
    stepSky(clock, 1234, 0)
    expect(skyNow.t).toBe(STEPPING_OUT)
    stepSky(clock, 1244, 0)
    expect(skyNow.t).toBe(STEPPING_OUT + 10)
  })

  it('tells everybody else how lively the aurora is, how hard it blows and what the weather is', () => {
    const clock = newSkyClock()
    stepSky(clock, 0, 0)
    const quiet = { activity: worldUniforms.uActivity.value, light: brightness() }
    expect(quiet.activity).toBeLessThan(0.2)
    expect(worldUniforms.uWind.value).toBeCloseTo(0.5, 5)
    expect(worldUniforms.uWeather.value.w).toBe(1)
    stepSky(clock, onset + 25 - STEPPING_OUT, 0)
    expect(worldUniforms.uActivity.value).toBeGreaterThan(0.65)
    expect(brightness()).toBeGreaterThan(quiet.light * 1.6)
    expect(brightness()).toBeLessThan(quiet.light * 4)
  })

  it('flares the arc itself when a light arrives, and the colour over everything only a little', () => {
    const clock = newSkyClock()
    skyClock.held = STEPPING_OUT + 6
    stepSky(clock, 0, 0)
    const [arc, light] = [skyNow.life.arc, brightness()]
    huntSky.flare = 1
    stepSky(clock, 0.1, 0)
    expect(skyNow.life.arc).toBeGreaterThan(arc + 0.15)
    expect(skyNow.life.arc).toBeGreaterThan(1)
    shapeAurora(skyNow.life, 0)
    expect(auroraUniforms.uFlare.value).toBe(1)
    expect(brightness()).toBeGreaterThan(light)
    expect(brightness()).toBeLessThan(light * 1.25)
  })

  it('lets a photograph move the clock or stop it, and says when it has jumped', () => {
    const clock = newSkyClock()
    stepSky(clock, 0, 0)
    expect(stepSky(clock, 0.1, 0)).toBe(false)
    skyClock.offset = 100
    expect(stepSky(clock, 0.2, 0)).toBe(true)
    expect(skyNow.t).toBeCloseTo(STEPPING_OUT + 100.2, 6)
    skyClock.held = 300
    expect(stepSky(clock, 0.3, 0)).toBe(true)
    expect(stepSky(clock, 9, 0)).toBe(false)
    expect(skyNow.t).toBe(300)
  })

  it('keeps a storm clear and at full activity, and lights the land more than any substorm', () => {
    const clock = newSkyClock()
    stepSky(clock, 0, 0)
    skyClock.offset = 175 - STEPPING_OUT
    stepSky(clock, 0, 0)
    expect(worldUniforms.uWeather.value.x).toBeGreaterThan(0.5)
    stepSky(clock, 0, 1)
    expect(worldUniforms.uWeather.value.x).toBe(0)
    expect(worldUniforms.uWeather.value.y).toBe(0)
    expect(worldUniforms.uActivity.value).toBe(1)
    const storm = brightness()
    skyClock.offset = onset + 25 - STEPPING_OUT
    stepSky(clock, 0, 0)
    expect(storm).toBeGreaterThan(brightness())
  })
})

describe('what the aurora is drawn with', () => {
  it('is an arc in the north on a quiet night: no breakup, hardly rayed, gently folded', () => {
    shapeAurora(substorm(20), 0)
    const [life, form] = [auroraUniforms.uLife.value, auroraUniforms.uForm.value]
    expect(life.x).toBeGreaterThan(0.4)
    expect(life.y).toBe(0)
    expect(life.w).toBeGreaterThan(3)
    expect(form.z).toBeCloseTo(0.9, 5)
    expect(form.w).toBeLessThan(0.3)
  })

  it('is rayed and folded hard overhead in a breakup', () => {
    shapeAurora(substorm(onset + 25), 0)
    const [life, form] = [auroraUniforms.uLife.value, auroraUniforms.uForm.value]
    expect(life.y).toBeGreaterThan(0.7)
    expect(life.w).toBeLessThan(0.3)
    expect(form.z).toBeGreaterThan(2.2)
    expect(form.w).toBeGreaterThan(0.55)
  })

  it('is a breakup that does not end in a storm, whatever the substorm is at', () => {
    shapeAurora(substorm(20), 1)
    const life = auroraUniforms.uLife.value
    expect(life.x).toBe(0)
    expect(life.y).toBe(1)
    expect(life.z).toBe(0)
    expect(life.w).toBeCloseTo(-0.6, 5)
  })
})
