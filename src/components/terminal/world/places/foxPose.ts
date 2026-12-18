import { smoothstep } from '../terrain'
import type { FoxBrain } from './foxBrain'
import { newStride, stride } from './foxGait'
import type { FoxUniforms } from './foxRig'

/**
 * Every number that bends the fox, one slot each. Angles are radians about the fox's own axes:
 * a limb or the spine turned positively swings the foot back and drops the nose.
 */
const NAMES = [
  'hipFL', 'hipFR', 'hipHL', 'hipHR', 'kneeFL', 'kneeFR', 'kneeHL', 'kneeHR', 'ankleFL', 'ankleFR', 'ankleHL', 'ankleHR',
  'lift', 'pitch', 'bend', 'headYaw', 'headPitch', 'headRoll', 'eyes', 'earLY', 'earLP', 'earRY', 'earRP', 'sit',
  'tailRaise', 'tailSweep', 'tailRipple', 'tailWrap', 'curl', 'flow',
] as const
type Name = (typeof NAMES)[number]
const AT = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Name, number>
export type Spec = Partial<Record<Name, number>>

export const newPose = () => new Float32Array(NAMES.length)

const STAND: Spec = { kneeFL: 0.08, kneeFR: 0.08, kneeHL: 0.1, kneeHR: 0.1, eyes: 1, earLP: 0.08, earRP: 0.08, earLY: 0.1, earRY: -0.1, tailRaise: 0.0, tailRipple: 0.05 }
const SIT: Spec = {
  sit: 1, pitch: -0.6, lift: -0.16, hipFL: 0.55, hipFR: 0.55, kneeFL: 0.1, kneeFR: 0.1, ankleFL: 0, ankleFR: 0,
  hipHL: -1.25, hipHR: -1.25, kneeHL: 1.85, kneeHR: 1.85, ankleHL: -0.9, ankleHR: -0.9, headPitch: 0.5, tailRaise: 0.2, tailWrap: -4.2, tailRipple: 0.03,
}
const CURL: Spec = {
  curl: 5.4, lift: -0.15, hipFL: -0.9, hipFR: -0.9, kneeFL: 2.1, kneeFR: 2.1, ankleFL: 0.4, ankleFR: 0.4, hipHL: -1.3, hipHR: -1.3, kneeHL: 2.2, kneeHR: 2.2,
  ankleHL: -1.0, ankleHR: -1.0, headPitch: 0.35, eyes: 0.1, earLP: -0.45, earRP: -0.45, tailRaise: 0.5, tailRipple: 0.02,
}
const LISTEN: Spec = { pitch: 0.1, hipFL: -0.7, kneeFL: 1.6, ankleFL: 0.5, headPitch: 0.3, earLP: 0.4, earRP: 0.4, earLY: 0.25, earRY: -0.25, tailRaise: 0.1 }
const CROUCH: Spec = {
  pitch: 0.28, lift: -0.1, hipFL: -0.2, hipFR: -0.2, kneeFL: 1.0, kneeFR: 1.0, ankleFL: 0.4, ankleFR: 0.4, hipHL: -0.7, hipHR: -0.7, kneeHL: 1.2, kneeHR: 1.2,
  ankleHL: -0.6, ankleHR: -0.6, earLP: 0.45, earRP: 0.45, tailRaise: -0.05, headPitch: 0.1,
}
const LEAP: Spec = { hipFL: -0.8, hipFR: -0.8, kneeFL: 0.35, kneeFR: 0.35, hipHL: 0.9, hipHR: 0.9, kneeHL: 0.3, kneeHR: 0.3, earLP: -0.2, earRP: -0.2, tailRaise: 0.45, tailRipple: 0.1 }
const DIG: Spec = { pitch: 0.95, lift: 0.1, hipFL: -0.5, hipFR: -0.5, kneeFL: 0.2, kneeFR: 0.2, hipHL: 0.5, hipHR: 0.5, kneeHL: 0.2, kneeHR: 0.2, earLP: -0.5, earRP: -0.5, tailRaise: 0.95, tailRipple: 0.2 }
const PET: Spec = { ...SIT, eyes: 0.08, headPitch: 0.3, earLP: -0.4, earRP: -0.4, headRoll: 0.2 }

const BY_ACT: Record<string, Spec> = { stand: STAND, sit: SIT, curl: CURL, listen: LISTEN, crouch: CROUCH, leap: LEAP, dig: DIG, shake: STAND, pet: PET, move: STAND }

const STRIDE = newStride()

function lay(out: Float32Array, spec: Spec) {
  out.fill(0)
  for (const name of NAMES) out[AT[name]] = STAND[name] ?? 0
  for (const name of NAMES) if (spec[name] !== undefined) out[AT[name]] = spec[name]
}

/** Legs, spine and tail of something on the move, laid over the standing pose */
function running(out: Float32Array, brain: FoxBrain, weight: number) {
  const s = stride(STRIDE, brain.phase, brain.speed)
  const fast = smoothstep(1.4, 5.5, brain.speed)
  for (let leg = 0; leg < 4; leg++) {
    out[AT.hipFL + leg] += (s.hip[leg] - out[AT.hipFL + leg]) * weight
    out[AT.kneeFL + leg] += (s.knee[leg] - out[AT.kneeFL + leg]) * weight
    out[AT.ankleFL + leg] += (s.ankle[leg] - out[AT.ankleFL + leg]) * weight
  }
  out[AT.lift] += s.lift * weight
  out[AT.pitch] += s.pitch * weight
  out[AT.bend] += s.bend * weight
  // The brush streams out behind when running and sways when walking
  out[AT.tailRaise] += (0.12 + fast * 0.5) * weight
  out[AT.tailRipple] += (0.06 + fast * 0.14) * weight
  out[AT.flow] = fast
}

function head(out: Float32Array, brain: FoxBrain, t: number) {
  const { look } = brain
  out[AT.headYaw] = look.yaw
  out[AT.headPitch] += -look.pitch
  out[AT.headRoll] += look.roll
  // Ears follow where it looks, and one flicks now and then
  const flick = Math.max(0, Math.sin(t * 0.9)) ** 9 * Math.sin(t * 38)
  out[AT.earLY] += look.yaw * 0.5
  out[AT.earRY] += look.yaw * 0.5
  out[AT.earLP] += flick * 0.25
  const blink = Math.sin(t * 1.35 + 1) > 0.985 || Math.sin(t * 2.9) > 0.998 ? 0.1 : 1
  out[AT.eyes] = Math.min(out[AT.eyes], blink)
}

function tailWag(out: Float32Array, brain: FoxBrain, t: number) {
  const glad = brain.joy
  out[AT.tailSweep] += Math.sin(t * 9.5) * 0.75 * glad + Math.sin(t * 0.8) * 0.18 * (1 - glad)
}

/** Whole-body shake when it comes up out of the snow */
function shake(out: Float32Array, brain: FoxBrain, t: number) {
  const fade = Math.max(0, 1 - brain.actT / 1.0)
  out[AT.bend] += Math.sin(t * 36) * 0.33 * fade
  out[AT.headYaw] -= Math.sin(t * 36) * 0.4 * fade
  out[AT.tailSweep] += Math.sin(t * 30) * 0.6 * fade
}

/** What the pose ought to be right now; `out` is then eased towards it by `ease` */
export function aim(out: Float32Array, brain: FoxBrain, t: number) {
  const act = brain.act
  lay(out, BY_ACT[act] ?? STAND)
  const walking = smoothstep(0.08, 0.5, brain.speed) * (act === 'move' || act === 'stand' || act === 'sit' ? 1 : 0)
  if (walking > 0) running(out, brain, walking)
  else out[AT.flow] = 0
  if (act === 'leap') {
    out[AT.lift] += brain.air
    out[AT.pitch] = -brain.airPitch
  }
  if (act === 'crouch') out[AT.bend] = Math.sin(t * 22) * 0.07 * smoothstep(0.1, 0.5, brain.actT)
  head(out, brain, t)
  tailWag(out, brain, t)
  if (act === 'shake') shake(out, brain, t)
}

/** Rates at which each kind of channel catches up: legs at a run, faces and tails more lazily */
function rate(i: number, moving: boolean): number {
  // On the move the legs are where the gait has them, near enough at once: any lag and the paws would not keep their ground
  if (i <= AT.ankleHR) return moving ? 90 : 9
  if (i === AT.curl || i === AT.lift || i === AT.pitch || i === AT.sit) return 5
  if (i === AT.eyes) return 22
  if (i >= AT.tailRaise) return i === AT.tailSweep ? 14 : 6
  return 11
}

export function ease(pose: Float32Array, target: Float32Array, dt: number, moving: boolean) {
  for (let i = 0; i < pose.length; i++) pose[i] += (target[i] - pose[i]) * (1 - Math.exp(-rate(i, moving) * dt))
}

/** Hands the pose to the shader */
export function apply(p: Float32Array, u: FoxUniforms) {
  u.uHip.value.set(p[AT.hipFL], p[AT.hipFR], p[AT.hipHL], p[AT.hipHR])
  u.uKnee.value.set(p[AT.kneeFL], p[AT.kneeFR], p[AT.kneeHL], p[AT.kneeHR])
  u.uAnkle.value.set(p[AT.ankleFL], p[AT.ankleFR], p[AT.ankleHL], p[AT.ankleHR])
  u.uBody.value.set(p[AT.lift], p[AT.pitch], p[AT.bend], p[AT.sit])
  u.uHead.value.set(p[AT.headYaw], p[AT.headPitch], p[AT.headRoll], p[AT.eyes])
  u.uEars.value.set(p[AT.earLY], p[AT.earLP], p[AT.earRY], p[AT.earRP])
  u.uTail.value.set(p[AT.tailRaise], p[AT.tailSweep], p[AT.tailRipple], p[AT.tailWrap])
  u.uCurl.value = p[AT.curl]
  u.uFlow.value = p[AT.flow]
}

export { AT as CHANNEL }
