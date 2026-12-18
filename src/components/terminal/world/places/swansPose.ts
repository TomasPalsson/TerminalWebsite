import { HIPS, type Frame } from './swansRig'

/**
 * What a swan is doing with itself, each from 0 (not at all) to 1 (wholly), but for the angles:
 * `sit` lying on the ice with its legs under it, `tuck` asleep with its bill under a wing, `ease` the neck drawn
 * back into its S, `preen` the bill down in the breast feathers, `call` neck up and bill to the sky,
 * `look` which way the head is turned (radians, + to its left), `stride` how much it is walking and `step` where in
 * a pair of steps it is (radians), `breath` where in a breath (radians).
 */
export type Pose = { sit: number; tuck: number; ease: number; preen: number; call: number; look: number; stride: number; step: number; breath: number }

export const atRest = (): Pose => ({ sit: 1, tuck: 0, ease: 1, preen: 0, call: 0, look: 0, stride: 0, step: 0, breath: 0 })

/** One way of holding the neck: how far each of its four bones and the head are bent forward (radians, back is less than 0) and leant to its left */
type Bend = { pitch: number[]; lean: number[]; turn: number[] }

const NONE = [0, 0, 0, 0, 0]
/** Drawn back over the breast and up again: how a swan at ease carries it */
const EASE: Bend = { pitch: [-0.5, -0.2, 0.2, 0.3, 0.2], lean: NONE, turn: NONE }
/** Up over the shoulder and wound round until the head lies on the back, the bill in the feathers of one wing */
const TUCK: Bend = { pitch: [-0.54, -0.9, 0.73, 0.69, -1.01], lean: NONE, turn: [0.03, 0.44, 0.82, 1.07, 1.08] }
/** Curled down and round to the breast */
const PREEN: Bend = { pitch: [0.1, 0.45, 0.75, 0.8, 0.7], lean: NONE, turn: [0.15, 0.3, 0.35, 0.3, 0.2] }
/** Stretched up, the bill lifted */
const CALL: Bend = { pitch: [0.12, 0.02, -0.05, -0.12, -0.6], lean: NONE, turn: NONE }
/** How a turn of the head is shared out up the neck */
const LOOK = [0.08, 0.17, 0.25, 0.25, 0.25]

/** How deep the body sinks when it lies down: its belly on the ice, a little flattened */
export const SINK = 0.185
/** How far the legs are drawn up into the belly when it lies */
const TUCKED_UP = 0.1
/** How far a leg swings either way at a walk (radians), and how much the body rolls over the leg that stands */
export const SWING = 0.42
const ROLL = 0.07

/** Stands the bones as the pose says. Tucked wins over everything the neck was doing; a call lifts it out of its ease. */
export function poseSwan(frame: Frame, pose: Pose) {
  const awake = 1 - pose.tuck
  const [ease, preen, call] = [pose.ease * awake * (1 - pose.call) * (1 - pose.preen), pose.preen * awake, pose.call * awake]
  const bones = [...frame.neck, frame.head]
  for (let i = 0; i < bones.length; i++) {
    const pitch = TUCK.pitch[i] * pose.tuck + EASE.pitch[i] * ease + PREEN.pitch[i] * preen + CALL.pitch[i] * call
    const turn = TUCK.turn[i] * pose.tuck + PREEN.turn[i] * preen + LOOK[i] * pose.look * awake * (1 - preen)
    bones[i].rotation.set(pitch, turn, TUCK.lean[i] * pose.tuck, 'YXZ')
  }
  const swing = Math.sin(pose.step) * pose.stride
  const breath = Math.sin(pose.breath)
  frame.body.position.y = -SINK * pose.sit + Math.abs(Math.cos(pose.step)) * pose.stride * 0.012
  frame.body.rotation.set(-0.05 * pose.sit, swing * 0.06, swing * ROLL, 'YXZ')
  frame.body.scale.set(1 + 0.012 * breath, 1 + 0.006 * breath, 1)
  const stand = 1 - 0.94 * pose.sit
  frame.legs.forEach((leg, i) => {
    // Drawn up into the belly feathers as it lies down
    leg.position.y = HIPS[i][1] + TUCKED_UP * pose.sit
    leg.scale.setScalar(stand)
    leg.rotation.set((i ? -swing : swing) * SWING, 0, (i ? swing : -swing) * ROLL * 0.6, 'YXZ')
  })
}
