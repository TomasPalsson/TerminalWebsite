'use client'

import React, { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Model } from '../SceneModels'
import { playFx } from '../../../utils/roomFx'
import { GAMES } from '../games'
import { recordScore } from '../games/bestScores'
import { GameConsole, type ConsoleEvents } from '../games/console'
import { FIELD } from '../games/game'
import { pad, request } from '../games/pad'
import { reactions } from '../reactions'
import { sceneStore, useSceneStore } from '../sceneStore'
import { TOUCH } from '../touch/things'
import { Touchable } from '../touch/Touchable'
import { SCOPE, TELEVISION, TV_SCREEN } from './placements'

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** A beam tracing a wandering Lissajous figure over an etched grid, with the glow trailing behind it */
const SCOPE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec2 uRatio;
  varying vec2 vUv;
  vec2 trace(float a) {
    float drift = uTime * 0.13;
    return vec2(sin(a * uRatio.x + drift), sin(a * uRatio.y + sin(drift * 0.7) * 1.5)) * 0.62;
  }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float beam = 0.0;
    float head = uTime * 2.4;
    for (int i = 0; i < 56; i++) {
      float k = float(i) / 56.0;
      vec2 a = trace(head - k * 6.28318);
      vec2 b = trace(head - (k + 1.0 / 56.0) * 6.28318);
      vec2 pa = p - a; vec2 ba = b - a;
      float d = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
      beam = max(beam, (smoothstep(0.035, 0.0, d) + 0.35 * smoothstep(0.16, 0.0, d)) * (1.0 - k * 0.75));
    }
    vec2 cell = abs(fract(p * 4.0) - 0.5);
    float grid = smoothstep(0.46, 0.5, max(cell.x, cell.y)) * 0.12;
    vec3 col = vec3(0.10, 1.0, 0.42) * beam * 1.9 + vec3(0.1, 0.5, 0.3) * grid + vec3(0.0, 0.035, 0.02);
    gl_FragColor = vec4(col * (1.0 - 0.5 * r * r), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** Frequencies across and down; each pair of whole numbers knots the beam another way */
const FIGURES: [number, number][] = [[3, 2], [1, 2], [5, 4], [3, 4], [1, 1], [5, 2]]

/** Surplus instrument with a live trace on its round tube */
export function Scope() {
  const material = useRef<THREE.ShaderMaterial>(null)
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uRatio: { value: new THREE.Vector2(3, 2) } }), [])
  useFrame(({ clock }) => {
    if (!material.current) return
    material.current.uniforms.uTime.value = clock.getElapsedTime()
    material.current.uniforms.uRatio.value.set(...FIGURES[reactions.scope % FIGURES.length])
  })
  return (
    <group position={SCOPE.at}>
      <group rotation={[0, SCOPE.turn, 0]}>
        <Touchable touch={TOUCH.scope}>
          <Model name="scope" />
        </Touchable>
        <mesh position={[-0.069, 0.141, 0.075]}>
          <circleGeometry args={[0.069, 48]} />
          <shaderMaterial ref={material} vertexShader={VERT} fragmentShader={SCOPE_FRAG} uniforms={uniforms} />
        </mesh>
      </group>
    </group>
  )
}

/** The television's own game is background; a visitor's needs to feel immediate */
const IDLE_FRAME = 1 / 24

const consoleEvents: ConsoleEvents = {
  random: Math.random,
  sfx: (name) => {
    if (sceneStore.getState().sound) playFx(name)
  },
  onGame: (def) => sceneStore.setState({ gameId: def?.id ?? null }),
  onOver: (def, score, result) => {
    if (result === 'won') sceneStore.celebrate()
    return recordScore(def.id, score)
  },
}

/** Canvas the television shows, with the console driving it */
class TelevisionSurface {
  readonly texture: THREE.CanvasTexture
  readonly machine = new GameConsole(GAMES, consoleEvents)
  private readonly ctx: CanvasRenderingContext2D
  private since = 0

  constructor() {
    const canvas = document.createElement('canvas')
    canvas.width = FIELD.w * 2
    canvas.height = FIELD.h * 2
    this.ctx = canvas.getContext('2d')!
    this.ctx.scale(2, 2)
    this.texture = new THREE.CanvasTexture(canvas)
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 4
  }

  advance(delta: number, played: boolean) {
    this.since += Math.min(delta, 0.1)
    if (!played && this.since < IDLE_FRAME) return
    if (this.machine.advance(this.since, pad.read())) pad.taken()
    this.since = 0
    this.machine.draw(this.ctx)
    this.texture.needsUpdate = true
  }
}

/** The television: Pong against itself until someone sits down, then a menu of games */
export function TelevisionPicture() {
  const surface = useMemo(() => new TelevisionSurface(), [])
  const playing = useSceneStore((s) => s.game)
  useEffect(() => () => surface.texture.dispose(), [surface])
  useEffect(() => {
    if (!playing) surface.machine.attract()
  }, [surface, playing])
  useFrame((_, delta) => {
    const wanted = request.current
    if (playing && wanted) {
      request.current = null
      if (wanted === 'menu') surface.machine.menu()
      else surface.machine.start(wanted)
    }
    surface.advance(delta, playing)
  })
  return (
    <group position={TELEVISION.at} rotation={[0, TELEVISION.turn, 0]} scale={TELEVISION.scale}>
      <mesh position={TV_SCREEN}>
        <planeGeometry args={[0.325, 0.25]} />
        <meshBasicMaterial map={surface.texture} color={[1.45, 1.45, 1.45]} toneMapped={false} />
      </mesh>
    </group>
  )
}
