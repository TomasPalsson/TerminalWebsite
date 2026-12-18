import * as THREE from 'three'

/** Shared by everything outdoors that needs the time, the sky or the land; written once a frame by World */
export const worldUniforms = {
  uTime: { value: 0 },
  uAurora: { value: null as THREE.Texture | null },
  uMountains: { value: null as THREE.Texture | null },
  /** Colour the aurora throws on the snow right now */
  uAuroraTint: { value: new THREE.Color(0.1, 0.5, 0.35) },
  /** 0 a quiet night … 1 a storm */
  uStorm: { value: 0 },
  /** 1 on a graphics chip that has to be spared (low and minimal quality): shaders leave their finest work out */
  uThrift: { value: 0 },
}
