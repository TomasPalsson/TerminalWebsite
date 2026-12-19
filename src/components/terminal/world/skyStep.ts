import * as THREE from 'three'
import { STEPPING_OUT, skyClock, substorm, weatherAt, type Substorm, type Weather } from './skyLife'
import { worldUniforms } from './worldUniforms'

/** What the sky and the weather are doing this frame; written by `stepSky` before anything else is asked */
export const skyNow = {
  /** Seconds of sky time: 0 is the start of the first substorm's cycle, and stepping out is `STEPPING_OUT` */
  t: STEPPING_OUT,
  life: substorm(STEPPING_OUT),
  weather: weatherAt(STEPPING_OUT),
}

/** The outdoor aurora's own uniforms (auroraShader.ts) */
export const auroraUniforms = { uLife: { value: new THREE.Vector4(0.6, 0, 0, 3.3) }, uForm: { value: new THREE.Vector4(0, 6, 0.9, 0.2) }, uFlare: { value: 0 } }

const mix = THREE.MathUtils.lerp

/**
 * How many of the hunt's lights are home, 0 … 1 (eased; HiddenLights writes it): the sky grows with every one. And
 * `flare`, 1 … 0: a light has just reached the sky, which flares up and settles again.
 */
export const huntSky = { home: 0, flare: 0 }
/** How much a light arriving brightens the arc, and the aurora's colour on snow, fog and sky, at the flare's height (every curtain is brightened too: `uFlare` in auroraShader.ts) */
export const FLARE_ARC = 0.2
export const FLARE_TINT = 0.15

/**
 * What the panorama is drawn with. A storm (every light found) is a breakup that does not end. Set when a turn
 * through the panorama's strips begins, so that no strip is drawn from a different moment than its neighbour.
 */
export function shapeAurora(life: Substorm, storm: number) {
  const breakup = Math.max(life.breakup, storm)
  const calm = 1 - storm
  auroraUniforms.uLife.value.set(life.arc * calm, breakup, life.patches * calm, mix(life.oval, -0.6, storm))
  const stirring = Math.max(0, life.arc - 0.45) / 0.55
  auroraUniforms.uForm.value.set(life.flow, life.surge, 0.9 + 1.9 * breakup, Math.min(1, 0.15 + 0.35 * stirring + 0.6 * breakup))
  auroraUniforms.uFlare.value = huntSky.flare
}

/** The colour the aurora throws on snow and sea: green that breathes towards teal, brighter and pinker in a breakup, violet in a storm */
function tint(out: THREE.Color, t: number, life: Substorm, storm: number) {
  const k = 0.5 + 0.5 * Math.sin(t * 0.21)
  const strength = (0.48 + 0.3 * huntSky.home + FLARE_TINT * huntSky.flare + 0.22 * Math.min(1, life.arc) + 1.15 * life.breakup * (1 - storm) + 0.4 * life.patches) * (0.9 + 0.1 * Math.sin(t * 0.37)) + storm * 2.4
  const pink = life.breakup * life.breakup * (1 - storm)
  out.setRGB((0.08 + 0.3 * storm * k + 0.16 * pink) * strength, (0.5 + 0.12 * k) * strength, (0.34 + 0.16 * (1 - k)) * strength)
}

/** State kept between frames by whoever steps the sky */
export type SkyClock = { began: number; last: number }
export const newSkyClock = (): SkyClock => ({ began: NaN, last: NaN })

/**
 * Moves the sky on to the world's time `t` and writes the shared uniforms that follow from it. Answers true when
 * the clock was moved by hand (or a frame took seconds), and what is drawn slowly has to start again.
 */
export function stepSky(clock: SkyClock, t: number, storm: number): boolean {
  if (Number.isNaN(clock.began)) clock.began = t
  const at = skyClock.held ?? t - clock.began + STEPPING_OUT + skyClock.offset
  const jumped = Math.abs(at - clock.last) > 2
  clock.last = at
  const u = worldUniforms
  skyNow.t = at
  const life = substorm(at, skyNow.life)
  // Each light home lifts the quiet arc and keeps the sky a little livelier. One arriving brightens the arc's own
  // sheets past their usual best, rather than the colour thrown over everything (the fog and the sky between the
  // curtains follow that), which washed the whole sky out
  life.arc = Math.min(1, life.arc + 0.45 * huntSky.home) + FLARE_ARC * huntSky.flare
  life.activity = Math.max(life.activity, 0.3 * huntSky.home, 0.4 * huntSky.flare)
  const weather: Weather = weatherAt(at, skyNow.weather)
  // The storm is a clear night's
  weather.veil *= 1 - storm
  weather.shower *= 1 - storm
  u.uActivity.value = Math.max(life.activity, storm)
  u.uWind.value = weather.wind
  u.uWeather.value.set(weather.veil, weather.shower, weather.front, weather.dust)
  tint(u.uAuroraTint.value, t, life, storm)
  return jumped
}
