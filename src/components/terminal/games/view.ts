import type { CameraGoal } from '../sceneStore'
import { TELEVISION, TV_SCREEN } from '../room/placements'

const SIT_BACK = 0.52

/** Right in front of the television's glass */
export function televisionView(): CameraGoal {
  const { at, turn, scale } = TELEVISION
  const [nx, nz] = [Math.sin(turn), Math.cos(turn)]
  const out = TV_SCREEN[2] * scale
  const y = at[1] + TV_SCREEN[1] * scale
  return {
    position: [at[0] + nx * (out + SIT_BACK), y + 0.03, at[2] + nz * (out + SIT_BACK)],
    target: [at[0] + nx * out, y, at[2] + nz * out],
  }
}
