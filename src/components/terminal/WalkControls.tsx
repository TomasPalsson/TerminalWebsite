'use client'

import React, { useEffect, useRef } from 'react'
import { PointerLockControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { ALCOVE, OBSTACLES, ROOM, exhibitNormal } from './exhibits'
import type { Exhibit } from './exhibits'
import { sceneStore, useSceneStore } from './sceneStore'
import { activateExhibit, closeCard, openCardLink } from './exhibitActions'
import { touchAimed } from './touch/TouchWorld'
import { throwSnowball } from './world/wishes'
import { arenaOf } from './world/arena'
import { useStride } from './world/stride'
import { releaseWalkLock, requestWalkLock, setWalkLockTarget } from './walkLock'

/** Eye height above the floor and how close you must be to an exhibit to inspect it */
const EYE_Y = ROOM.floorY + 1.55
const REACH = 2.1
const FACING_MIN = 0.82
const MARGIN = 0.25

const MOVE_KEYS: Record<string, keyof Moves> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}

export type Moves = { forward: boolean; back: boolean; left: boolean; right: boolean; sprint: boolean; /** Asked for, until the feet leave the ground */ jump: boolean }

/** Keeps the player inside the room and out of the furniture */
export function clampToRoom(p: THREE.Vector3, previous: THREE.Vector3) {
  // In the nook (or stepping into it through its opening) the left limit is the nook's far wall
  const inNook = previous.x < ROOM.minX + MARGIN
  const nookRow = p.z > ALCOVE.minZ + MARGIN && p.z < ALCOVE.maxZ - MARGIN
  p.x = THREE.MathUtils.clamp(p.x, (inNook || nookRow ? ALCOVE.minX : ROOM.minX) + MARGIN, ROOM.maxX - MARGIN)
  p.z = inNook
    ? THREE.MathUtils.clamp(p.z, ALCOVE.minZ + MARGIN, ALCOVE.maxZ - MARGIN)
    : THREE.MathUtils.clamp(p.z, ROOM.minZ + MARGIN, ROOM.maxZ - MARGIN)
  OBSTACLES.forEach((box) => {
    const inside = p.x > box.minX && p.x < box.maxX && p.z > box.minZ && p.z < box.maxZ
    if (!inside) return
    // Slide along whichever axis was not blocked
    const xBlocked = previous.x > box.minX && previous.x < box.maxX
    const zBlocked = previous.z > box.minZ && previous.z < box.maxZ
    if (zBlocked) p.x = previous.x
    if (xBlocked) p.z = previous.z
    if (xBlocked && zBlocked) p.copy(previous)
  })
  p.y = EYE_Y
}

/** Nearest exhibit within reach that the player is roughly facing, or null; `pitch` settles things hung above each other */
export function findNearExhibit(exhibits: Exhibit[], position: THREE.Vector3, forward: THREE.Vector3, pitch?: number): string | null {
  let best: { id: string; score: number } | null = null
  exhibits.forEach((e) => {
    // The window spans the whole wall, so it is wherever you are looking out of it
    const halfWidth = e.kind === 'window' ? e.size[0] / 2 : 0
    const x = THREE.MathUtils.clamp(position.x, e.position[0] - halfWidth, e.position[0] + halfWidth)
    const dx = x - position.x
    const dz = e.position[2] - position.z
    const dist = Math.hypot(dx, dz)
    if (dist > REACH) return
    const facing = (dx * forward.x + dz * forward.z) / (dist || 1)
    const [nx, nz] = exhibitNormal(e)
    // Must be in front of the exhibit's face and looking fairly straight at it (≈35° cone)
    const inFront = (dx * nx + dz * nz) < 0.1
    if (facing < FACING_MIN || !inFront) return
    // Prefer what is centred over what is merely close
    const aimY = position.y + Math.tan(pitch ?? 0) * dist
    const halfHeight = e.kind === 'window' ? e.size[1] / 2 : 0
    const y = THREE.MathUtils.clamp(aimY, e.position[1] - halfHeight, e.position[1] + halfHeight)
    const offPitch = pitch === undefined ? 0 : Math.abs(Math.atan2(y - position.y, dist) - pitch)
    const score = dist * (1.6 - facing + offPitch * 2)
    if (!best || score < best.score) best = { id: e.id, score }
  })
  return best ? (best as { id: string }).id : null
}

const IDLE: Moves = { forward: false, back: false, left: false, right: false, sprint: false, jump: false }

/** Capture-phase key handling so KeyPressProvider (window, bubble phase) never sees walking keys */
function useWalkKeys(walk: boolean, moves: React.MutableRefObject<Moves>) {
  useEffect(() => {
    if (!walk) return
    const down = (e: KeyboardEvent) => {
      // On the rocket every key belongs to the trip (VoyageOverlay): it flies home
      if (sceneStore.getState().voyage || sceneStore.getState().arena) return
      const move = MOVE_KEYS[e.code]
      if (move) moves.current[move] = true
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') moves.current.sprint = true
      if (e.code === 'Space' && !e.repeat) moves.current.jump = true
      const { nearExhibit, focusedExhibit } = sceneStore.getState()
      if (e.code === 'KeyE' || e.code === 'Enter') {
        if (focusedExhibit) closeCard()
        // What the crosshair is on comes before what merely hangs nearby
        else if (!touchAimed() && nearExhibit) activateExhibit(nearExhibit)
      }
      if (e.code === 'KeyF' && !e.repeat) throwSnowball()
      if (e.code === 'KeyM' && !e.repeat) sceneStore.toggle('map')
      if (focusedExhibit && /^Digit[1-4]$/.test(e.code)) openCardLink(Number(e.code.slice(5)))
      // Always a way out: Esc (when the browser passes it on) or Q, even without pointer lock.
      // With a card open they just close the card.
      if (e.code === 'Escape' || e.code === 'KeyQ') {
        if (focusedExhibit) closeCard()
        else sceneStore.setState({ walk: false })
      }
      e.stopImmediatePropagation()
      e.preventDefault()
    }
    const throwing = (e: MouseEvent) => e.button === 2 && document.pointerLockElement && throwSnowball()
    const up = (e: KeyboardEvent) => {
      const move = MOVE_KEYS[e.code]
      if (move) moves.current[move] = false
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') moves.current.sprint = false
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('mousedown', throwing)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('mousedown', throwing)
      moves.current = { ...IDLE }
    }
  }, [walk, moves])
}

/** Spawns the player, and hands the mouse back and forth between the walk and any open card */
function useWalkSession(walk: boolean, cardOpen: boolean) {
  const { camera, gl } = useThree()
  const place = useSceneStore((s) => s.place)
  // The HUD's "click to look around" needs the canvas to request the lock from a real click
  useEffect(() => {
    setWalkLockTarget(gl.domElement)
    return () => setWalkLockTarget(null)
  }, [gl])

  // Enter: start where the place says. The lock is *attempted* here (Chrome grants it
  // within the click's activation window); Firefox only grants it from inside a handler, so
  // the HUD shows a click target until the lock arrives.
  useEffect(() => {
    if (!walk) return
    const { x, z, look } = arenaOf(place, clampToRoom).start()
    camera.position.set(x, arenaOf(place, clampToRoom).floor(x, z) + arenaOf(place, clampToRoom).eye, z)
    camera.lookAt(look)
  }, [walk, camera, place])

  useEffect(() => {
    if (!walk) return
    const { roomLights } = sceneStore.getState()
    sceneStore.setState({ roomLights: true })
    requestWalkLock()
    return () => {
      // Walking through the portal keeps the mouse: the arena takes it over
      if (!sceneStore.getState().arena) releaseWalkLock()
      // The ceiling lamp would glare on the screen
      sceneStore.setState({ nearExhibit: null, pointerLocked: false, roomLights })
    }
  }, [walk])

  // A card releases the mouse so its links can be clicked; closing it asks for the mouse again
  const hadCard = useRef(false)
  useEffect(() => {
    if (walk && cardOpen) releaseWalkLock()
    else if (walk && hadCard.current) requestWalkLock()
    hadCard.current = cardOpen
  }, [walk, cardOpen])
}

const FORWARD = new THREE.Vector3()

/**
 * First-person controls: pointer lock for looking, WASD/arrows to move, Shift to sprint, E to inspect.
 * Swallows keyboard events so the terminal does not type while you walk.
 */
export default function WalkControls() {
  const walk = useSceneStore((s) => s.walk)
  const cardOpen = useSceneStore((s) => s.focusedExhibit !== null)
  const { gl } = useThree()
  const place = useSceneStore((s) => s.place)
  const moves = useRef<Moves>({ ...IDLE })
  const lastNear = useRef<string | null>(null)

  useWalkSession(walk, cardOpen)
  useWalkKeys(walk, moves)
  useStride(walk, place, moves)

  useFrame(({ camera }) => {
    // Exhibits are all indoors
    if (!walk) return
    const forward = camera.getWorldDirection(FORWARD)
    const pitch = Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1))
    forward.y = 0
    const near = place === 'room' ? findNearExhibit(sceneStore.getState().exhibits, camera.position, forward.normalize(), pitch) : null
    if (near !== lastNear.current) {
      lastNear.current = near
      sceneStore.setState({ nearExhibit: near })
    }
  })

  return (
    <PointerLockControls
      // R3F connects its events to the wrapper div; pin the lock to the canvas so it matches requestWalkLock
      domElement={gl.domElement}
      enabled={walk}
      selector="#walk-lock-target"
      onLock={() => {
        // Granted too late: the visitor has already left
        if (sceneStore.getState().walk) sceneStore.setState({ pointerLocked: true })
        else releaseWalkLock()
      }}
      onUnlock={() => {
        // Browsers keep the Esc that frees the mouse to themselves, so losing the lock is how it arrives here.
        // A card lets go of the mouse on purpose, and so does switching tabs: those keep walking.
        // Chrome also reports a loss just before the first lock arrives; only one that was held can be lost.
        const { focusedExhibit, pointerLocked } = sceneStore.getState()
        const leaving = pointerLocked && focusedExhibit === null && document.hasFocus()
        sceneStore.setState(leaving ? { pointerLocked: false, walk: false } : { pointerLocked: false })
      }}
    />
  )
}
