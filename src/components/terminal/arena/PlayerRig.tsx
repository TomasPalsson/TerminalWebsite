import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GUN_GREEN, GUN_TIERS, gunTier, makeFlashTexture, makeScreenTexture } from './gunModel'
import { useArenaModels } from './swarmModels'
import { attachInput } from './playerInput'
import { startGunSwap, stepPlayer } from './playerFrame'

/** Drawn after everything and ignoring depth, so the gun never sinks into an enemy */
const ON_TOP = 1000

type GunPair = { body: THREE.BufferGeometry; glow: THREE.BufferGeometry }

/** Each tier's two meshes come from the Blender bake: <name>_body (vertex coloured) and <name>_glow; older bakes fall back to the blaster */
function tierGeometries(models: Record<string, THREE.BufferGeometry>): GunPair[] {
  return GUN_TIERS.map((name) => ({
    body: models[name + '_body'] ?? models.gun_body,
    glow: models[name + '_glow'] ?? models.gun_glow,
  }))
}

/** Everything the gun is made of; built once per mount */
function buildKit() {
  const screenMap = makeScreenTexture()
  const flashMap = makeFlashTexture()
  // The gun is drawn normally, not over everything: its parts must hide each other. It sits 0.55 m from the eye,
  // closer than anything in the arena gets, so nothing clips into it.
  const front = { depthTest: false, depthWrite: false } as const
  return {
    bodyMat: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.38, emissive: '#05070a' }),
    glowMat: new THREE.MeshBasicMaterial({ color: GUN_GREEN, toneMapped: false }),
    screen: new THREE.PlaneGeometry(0.075, 0.05),
    screenMat: new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false }),
    flashMat: new THREE.SpriteMaterial({ map: flashMap, blending: THREE.AdditiveBlending, transparent: true, toneMapped: false, ...front }),
    screenMap,
    flashMap,
  }
}

/** Movement, aim, camera feel and the gun in your hands. Mount inside the arena's Canvas. */
export function PlayerRig() {
  const gl = useThree((s) => s.gl)
  const models = useArenaModels()
  const kit = useMemo(() => buildKit(), [])
  const tiers = useMemo(() => tierGeometries(models), [models])
  const gunRef = useRef<THREE.Group>(null)
  const spriteRef = useRef<THREE.Sprite>(null)
  const glowRef = useRef<THREE.Mesh>(null)
  const bodyRef = useRef<THREE.Mesh>(null)
  const tierRef = useRef(0)

  useEffect(() => attachInput(gl.domElement), [gl])
  useEffect(
    () => () => {
      Object.values(kit).forEach((o) => o.dispose())
    },
    [kit],
  )

  useFrame((state, dt) => {
    const gun = gunRef.current
    const sprite = spriteRef.current
    const glow = glowRef.current
    const body = bodyRef.current
    if (!gun || !sprite || !glow || !body || !(state.camera instanceof THREE.PerspectiveCamera)) return
    const tier = gunTier()
    if (tier !== tierRef.current) {
      tierRef.current = tier
      body.geometry = tiers[tier].body
      glow.geometry = tiers[tier].glow
      startGunSwap()
    }
    stepPlayer(state.camera, { gun, sprite, glow: glow.material as THREE.MeshBasicMaterial }, dt)
  })

  return (
    <group ref={gunRef} renderOrder={ON_TOP}>
      <mesh ref={bodyRef} geometry={tiers[0].body} material={kit.bodyMat} renderOrder={ON_TOP} frustumCulled={false} />
      <mesh ref={glowRef} geometry={tiers[0].glow} material={kit.glowMat} renderOrder={ON_TOP + 1} frustumCulled={false} />
      <mesh geometry={kit.screen} material={kit.screenMat} position={[-0.0475, 0.0, 0.11]} rotation={[0, -Math.PI / 2, 0]} renderOrder={ON_TOP + 1} frustumCulled={false} />
      <sprite ref={spriteRef} material={kit.flashMat} position={[0, 0.03, -0.6]} renderOrder={ON_TOP + 2} visible={false} frustumCulled={false} />
    </group>
  )
}
