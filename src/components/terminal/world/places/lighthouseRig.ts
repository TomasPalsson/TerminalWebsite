import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { worldUniforms } from '../worldUniforms'
import { angleAt, lensFacing, lightState, pulseAt, settle, throughPoint } from './lighthouseBehaviour'
import { GROUND, LAMP_Y, SITE } from './lighthouseLayout'

const LAMP: [number, number, number] = [SITE.x, GROUND + LAMP_Y, SITE.z]

/** The parts that move every frame, and the frame loop that moves them */
export function useRig() {
  const lens = useRef<THREE.Mesh>(null)
  const volume = useRef<THREE.Mesh>(null)
  useFrame(({ camera }, delta) => {
    const power = settle(delta)
    const angle = angleAt(worldUniforms.uTime.value)
    const dx = camera.position.x - LAMP[0]
    const dy = camera.position.y - LAMP[1]
    const dz = camera.position.z - LAMP[2]
    lightState.flash = throughPoint(angle, dx, dy, dz) * power
    lightState.glint = lensFacing(angle, dx, dz) * power
    lightState.level = power * (0.55 + 0.45 * pulseAt(angle))
    if (lens.current) {
      lens.current.rotation.y = angle
      const paint = lens.current.material as THREE.MeshBasicMaterial
      paint.color.setScalar(0.1 + power * (1.1 + lightState.glint * 1.2 + lightState.flash * 4))
    }
    const uniforms = (volume.current?.material as THREE.ShaderMaterial | undefined)?.uniforms
    if (!uniforms) return
    // Close to the lamp a glare as wide as a house would only be in the way
    const far = THREE.MathUtils.smoothstep(Math.hypot(dx, dy, dz), 3, 45)
    uniforms.uAngle.value = angle
    uniforms.uLevel.value = power
    uniforms.uGlow.value = lightState.level
    uniforms.uGlare.value = power * (0.25 + 0.55 * lightState.glint + 1.4 * lightState.flash) * (0.3 + 0.7 * far)
    uniforms.uSize.value = (7 + 15 * lightState.flash + 6 * lightState.glint) * (0.12 + 0.88 * far)
  })
  return { lens, volume }
}
