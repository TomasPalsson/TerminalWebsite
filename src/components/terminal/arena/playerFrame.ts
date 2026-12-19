import * as THREE from 'three'
import { ARENA } from './types'
import { MUZZLE_LOCAL, GUN_GREEN } from './gunModel'
import { blocked, input } from './playerInput'
import { isDashing, MOVE, newMoveState, noKeys, stepMove } from './playerMove'
import { entry, juice, pilot } from './pilot'

const BASE_FOV = 80
const FLASH_TIME = 0.07
/** Where the gun sits relative to the eye, and how far it kicks back (m) and up (rad) at full recoil */
const GUN_AT = { x: 0.32, y: -0.28, z: -0.55 }
const KICK_BACK = 0.09
const KICK_UP = (5.5 * Math.PI) / 180

const move = newMoveState()
/** Seconds for the new gun to rise into view */
const SWAP_TIME = 0.45
/** Seconds over which the room's narrower lens widens into the arena's after walking through the portal */
const ENTRY_EASE = 1.6
const rig = { swap: 0, bob: 0, bobAmp: 0, fovExtra: 0, entry: 0, lastRecoil: 0, flashT: 0, swayX: 0, swayY: 0, roll: 0, lastX: NaN, lastZ: NaN }
const none = noKeys()

/** The gun changed tier: it drops out of view and rises back in */
export function startGunSwap() {
  rig.swap = SWAP_TIME
}
const glowBase = new THREE.Color(GUN_GREEN)
const v = new THREE.Vector3()
const e = new THREE.Euler()
const q = new THREE.Quaternion()

/** The run put us somewhere else (a retry): start over from there, looking down -z */
function resyncIfMoved() {
  if (pilot.x === rig.lastX && pilot.z === rig.lastZ) return
  Object.assign(move, newMoveState(pilot.x, pilot.z))
  // Through the portal: keep the look, and let the room's narrower lens widen into the arena's
  const pose = entry.pose
  entry.pose = null
  input.yaw = pose?.yaw ?? 0
  input.pitch = pose?.pitch ?? 0
  rig.fovExtra = pose ? pose.fov - BASE_FOV : 0
  // Through the portal the lens widens slowly and the gun rises into the hands, instead of both snapping in
  rig.entry = pose ? ENTRY_EASE : 0
  if (pose) rig.swap = SWAP_TIME * 2
  rig.lastRecoil = 0
}

function walk(dt: number) {
  const wait = blocked()
  stepMove(move, wait ? none : input.keys, input.yaw, dt, pilot.speed, pilot.dashCd)
  if (wait) Object.assign(input.keys, noKeys())
  const dash = isDashing(move)
  if (dash && pilot.invulnerable === false) juice.kick = 10
  pilot.invulnerable = dash
  // Auto-fire, like every survivor game: moving and aiming are the skill, the trigger is not
  pilot.firing = pilot.locked && !wait
  const speed = Math.hypot(move.vx, move.vz)
  rig.bobAmp += ((move.grounded && !dash ? Math.min(1, speed / MOVE.speed) : 0) - rig.bobAmp) * (1 - Math.exp(-10 * dt))
  rig.bob += speed * dt * 1.3
  rig.entry = Math.max(0, rig.entry - dt)
  rig.fovExtra += ((dash ? 6 : 0) - rig.fovExtra) * (1 - Math.exp(-(rig.entry > 0 ? 2.2 : 12) * dt))
}

function aimCamera(camera: THREE.PerspectiveCamera) {
  const { yaw, pitch } = input
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  const s = juice.shake
  camera.position.set(
    move.x + Math.cos(rig.bob) * 0.025 * rig.bobAmp + (Math.random() - 0.5) * 2 * s,
    move.y + ARENA.eye + Math.abs(Math.sin(rig.bob)) * 0.05 * rig.bobAmp + (Math.random() - 0.5) * 2 * s,
    move.z + (Math.random() - 0.5) * 2 * s,
  )
  const fov = BASE_FOV + juice.kick + rig.fovExtra
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
  const cp = Math.cos(pitch)
  Object.assign(pilot, { x: camera.position.x, y: camera.position.y, z: camera.position.z })
  pilot.dir.x = -Math.sin(yaw) * cp
  pilot.dir.y = Math.sin(pitch)
  pilot.dir.z = -Math.cos(yaw) * cp
  rig.lastX = pilot.x
  rig.lastZ = pilot.z
}

function poseGun(camera: THREE.PerspectiveCamera, gun: THREE.Group, dt: number) {
  const follow = 1 - Math.exp(-9 * dt)
  // Mouse turns drag the gun the other way, then it settles
  rig.swayX += (THREE.MathUtils.clamp(input.dx * 0.0015, -0.05, 0.05) - rig.swayX) * follow
  rig.swayY += (THREE.MathUtils.clamp(input.dy * 0.0015, -0.05, 0.05) - rig.swayY) * follow
  input.dx = 0
  input.dy = 0
  rig.roll += ((isDashing(move) ? 0.35 : 0) - rig.roll) * (1 - Math.exp(-14 * dt))
  const r = juice.recoil
  rig.swap = Math.max(0, rig.swap - dt)
  // Capped: a longer swap (the portal entry) just keeps the gun lowered a while before it rises
  const lift = Math.min(1, rig.swap / SWAP_TIME) ** 2
  const walkX = Math.sin(rig.bob) * 0.012 * rig.bobAmp
  const walkY = -Math.abs(Math.cos(rig.bob)) * 0.014 * rig.bobAmp
  v.set(GUN_AT.x - rig.swayX + walkX, GUN_AT.y + rig.swayY + walkY - lift * 0.4, GUN_AT.z + r * KICK_BACK).applyQuaternion(camera.quaternion).add(camera.position)
  gun.position.copy(v)
  e.set(r * KICK_UP - rig.swayY * 2 - lift * 0.5, -rig.swayX * 2, rig.roll)
  gun.quaternion.copy(camera.quaternion).multiply(q.setFromEuler(e))
  v.set(...MUZZLE_LOCAL).applyQuaternion(gun.quaternion).add(gun.position)
  Object.assign(pilot.muzzle, { x: v.x, y: v.y, z: v.z })
}

function flash(sprite: THREE.Sprite, glow: THREE.MeshBasicMaterial, dt: number) {
  if (juice.recoil > rig.lastRecoil + 0.01) rig.flashT = FLASH_TIME
  rig.lastRecoil = juice.recoil
  rig.flashT = Math.max(0, rig.flashT - dt)
  const on = rig.flashT > 0
  sprite.visible = on
  if (on) {
    sprite.material.rotation = Math.random() * Math.PI
    sprite.scale.setScalar(0.34 + Math.random() * 0.18)
  }
  glow.color.copy(glowBase).multiplyScalar(1 + (rig.flashT / FLASH_TIME) * 3 + juice.recoil * 0.8)
}

export type PlayerParts = { gun: THREE.Group; sprite: THREE.Sprite; glow: THREE.MeshBasicMaterial }

/** One frame of the player: move, aim, pose the gun, then let the juice settle */
export function stepPlayer(camera: THREE.PerspectiveCamera, parts: PlayerParts, rawDt: number) {
  const dt = Math.min(rawDt, 0.05)
  resyncIfMoved()
  walk(dt)
  aimCamera(camera)
  poseGun(camera, parts.gun, dt)
  flash(parts.sprite, parts.glow, dt)
  juice.shake *= Math.exp(-8 * dt)
  juice.kick *= Math.exp(-6 * dt)
  juice.recoil *= Math.exp(-13 * dt)
  rig.lastRecoil = juice.recoil
}
