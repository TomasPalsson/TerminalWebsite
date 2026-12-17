import type React from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { BELL_SECONDS, GIFTS, WINDOWS, bellSwing, gazeAt, noGift, stepGift, windowLevel, type GiftState } from './elfRockBehaviour'
import { levels, spriteUniforms } from './elfRockMagic'
import { bellUniform } from './elfRockShaders'
import { playChange } from './elfRockSound'

/** What is going on right now; written by touches and read every frame. Module-level because there is one rock. */
export const live = {
  knockAt: -100,
  bellAt: -100,
  pulses: [0, 0, 0, 0, 0],
  gift: noGift as GiftState,
  popAt: -100,
  still: 0,
}

const seconds = () => performance.now() / 1000
const HERE = new THREE.Vector3()
const FRONT = new THREE.Vector3()
const LAST = new THREE.Vector3()
const TO = new THREE.Vector3()

/** Back to a quiet evening: a rock that is mounted again starts with nothing knocked, rung or left on the stone */
export function resetLife() {
  Object.assign(live, { knockAt: -100, bellAt: -100, gift: noGift, popAt: -100, still: 0 })
  live.pulses.fill(0)
}

/** The windows' lights, the bell, the mushrooms' glow, where you stand (for the fireflies) and the gift behind your back */
export function useLife(group: React.RefObject<THREE.Group | null>, stone: THREE.Vector3, onGift: (item: number) => void) {
  const camera = useThree((s) => s.camera)
  useFrame((_, delta) => {
    const now = seconds()
    for (let w = 0; w < WINDOWS; w++) levels[1 + w] = windowLevel(now - live.knockAt, w)
    for (let i = 0; i < live.pulses.length; i++) {
      live.pulses[i] = Math.max(0, live.pulses[i] - delta * 0.7)
      levels[10 + i] = 0.5 + live.pulses[i] * 2.2
    }
    bellUniform.value = now - live.bellAt < BELL_SECONDS ? bellSwing(now - live.bellAt) : 0
    const g = group.current
    if (!g) return
    // Standing still: the fireflies come closer. Turning your head does not count as moving.
    live.still = camera.position.distanceTo(LAST) / Math.max(delta, 1e-3) < 0.12 ? live.still + delta : Math.max(0, live.still - delta * 4)
    LAST.copy(camera.position)
    spriteUniforms.uStill.value = THREE.MathUtils.clamp((live.still - 1.5) / 4, 0, 1)
    spriteUniforms.uCam.value.copy(g.worldToLocal(HERE.copy(camera.position)))
    watchGift(g, camera, stone, onGift)
  })
}

/** Looking away and back is what turns the coin into something else */
function watchGift(g: THREE.Group, camera: THREE.Camera, stone: THREE.Vector3, onGift: (item: number) => void) {
  if (live.gift.phase === 'none') return
  const world = g.localToWorld(TO.copy(stone))
  const distance = world.distanceTo(camera.position)
  const cosine = camera.getWorldDirection(FRONT).dot(world.sub(camera.position).normalize())
  const step = stepGift(live.gift, gazeAt(cosine, distance))
  live.gift = step.state
  if (!step.changed) return
  live.popAt = seconds()
  onGift(step.state.item)
  playChange()
}

export const giftName = (item: number) => GIFTS[item]
