import { heightAt } from './terrain'
import { ARENA } from './types'

/** Feet position and velocity plus the little clocks that make jumping and dashing work. Metres, seconds. */
export type MoveState = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  grounded: boolean
  /** Double jump already spent since leaving the floor */
  airJumped: boolean
  /** Seconds of dash left, and seconds until the next one is allowed */
  dashT: number
  dashCd: number
  /** Unit direction of the dash in progress */
  dashX: number
  dashZ: number
}

/** Held directions; `jump` and `dash` are presses: stepMove clears them once it has used them */
export type MoveKeys = { fwd: boolean; back: boolean; left: boolean; right: boolean; jump: boolean; dash: boolean }

export const MOVE = {
  speed: 7,
  groundAccel: 60,
  airAccel: 18,
  /** Share of horizontal speed kept per second when gliding in the air with no input */
  airDrag: 0.6,
  gravity: 24,
  jump: 8.2,
  doubleJump: 7.5,
  dashTime: 0.18,
  dashSpeed: 26,
  dashCooldown: 0.9,
  /** Keeps the whole body inside the glowing wall */
  wallGap: 0.8,
} as const
/** Longest drop the feet follow without leaving the ground, metres */
const STEP_DOWN = 0.35

export const newMoveState = (x = 0, z = 8): MoveState => ({
  x, y: heightAt(x, z), z, vx: 0, vy: 0, vz: 0, grounded: true, airJumped: false, dashT: 0, dashCd: 0, dashX: 0, dashZ: -1,
})

export const noKeys = (): MoveKeys => ({ fwd: false, back: false, left: false, right: false, jump: false, dash: false })

/** Moves a vector's length towards a target vector by at most `step` */
function approach(s: MoveState, tx: number, tz: number, step: number) {
  const dx = tx - s.vx
  const dz = tz - s.vz
  const len = Math.hypot(dx, dz)
  if (len <= step) {
    s.vx = tx
    s.vz = tz
  } else {
    s.vx += (dx / len) * step
    s.vz += (dz / len) * step
  }
}

function startDash(s: MoveState, ix: number, iz: number, yaw: number, cdMult: number) {
  // Standing still: dash where you are looking
  const dx = ix || iz ? ix : -Math.sin(yaw)
  const dz = ix || iz ? iz : -Math.cos(yaw)
  const len = Math.hypot(dx, dz) || 1
  s.dashX = dx / len
  s.dashZ = dz / len
  s.dashT = MOVE.dashTime
  s.dashCd = MOVE.dashCooldown * cdMult
}

function jumpAndPads(s: MoveState, keys: MoveKeys) {
  if (s.grounded && s.y <= heightAt(s.x, s.z) + 0.01) {
    for (const p of ARENA.pads) {
      if (Math.hypot(s.x - p.x, s.z - p.z) < p.r) {
        s.vy = ARENA.lift
        s.grounded = false
        s.airJumped = false
      }
    }
  }
  if (!keys.jump) return
  if (s.grounded) {
    s.vy = MOVE.jump
    s.grounded = false
    s.airJumped = false
  } else if (!s.airJumped) {
    s.vy = MOVE.doubleJump
    s.airJumped = true
  }
}

/**
 * One step of walking, jumping and dashing. `yaw` is radians about y (0 looks down -z); `speedMult` is the run's
 * speed upgrade. Mutates `s`, and clears the `jump` and `dash` presses in `keys`.
 */
export function stepMove(s: MoveState, keys: MoveKeys, yaw: number, dt: number, speedMult: number, dashCdMult = 1) {
  const fwd = Number(keys.fwd) - Number(keys.back)
  const side = Number(keys.right) - Number(keys.left)
  // Forward is (-sin, -cos), right is (cos, -sin)
  let ix = -Math.sin(yaw) * fwd + Math.cos(yaw) * side
  let iz = -Math.cos(yaw) * fwd - Math.sin(yaw) * side
  const il = Math.hypot(ix, iz)
  if (il > 0) {
    ix /= il
    iz /= il
  }

  if (keys.dash && s.dashCd <= 0) startDash(s, ix, iz, yaw, dashCdMult)
  s.dashCd = Math.max(0, s.dashCd - dt)
  jumpAndPads(s, keys)
  keys.jump = false
  keys.dash = false

  if (s.dashT > 0) {
    s.dashT = Math.max(0, s.dashT - dt)
    s.vx = s.dashX * MOVE.dashSpeed
    s.vz = s.dashZ * MOVE.dashSpeed
    // A dash is flat: gravity waits until it is over
    s.vy = Math.max(s.vy, 0)
  } else {
    const top = MOVE.speed * speedMult
    if (s.grounded) approach(s, ix * top, iz * top, MOVE.groundAccel * dt)
    else if (il > 0) approach(s, ix * top, iz * top, MOVE.airAccel * dt)
    else {
      const keep = Math.exp(-MOVE.airDrag * dt)
      s.vx *= keep
      s.vz *= keep
    }
    s.vy -= MOVE.gravity * dt
  }

  const wasGrounded = s.grounded
  s.x += s.vx * dt
  s.z += s.vz * dt
  s.y += s.vy * dt
  // Walking downhill stays glued to the ground instead of hopping off every crest
  const floor = heightAt(s.x, s.z)
  if (s.vy <= 0 && s.y <= floor + (wasGrounded ? STEP_DOWN : 0)) {
    s.y = floor
    s.vy = 0
    s.grounded = true
    s.airJumped = false
  } else s.grounded = false

  const max = ARENA.radius - MOVE.wallGap
  const d = Math.hypot(s.x, s.z)
  if (d > max) {
    s.x *= max / d
    s.z *= max / d
  }
}

export const isDashing = (s: MoveState) => s.dashT > 0
