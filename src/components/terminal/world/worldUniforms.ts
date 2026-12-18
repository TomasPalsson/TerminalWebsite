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
  /** How lively the aurora is: 0.1 a quiet arc, 0.3 pulsating patches, 1 the height of a breakup (skyLife.ts) */
  uActivity: { value: 0.1 },
  /** How hard it blows: 0.5 calm, 1 an ordinary night, over 2 in a gust. Whatever sways multiplies by it */
  uWind: { value: 1 },
  /** x thin high cloud 0..1, y how heavy the snow shower is, z metres along the wind where it stands, w ice in the air */
  uWeather: { value: new THREE.Vector4(0, 0, -1e4, 0) },
  /** 1 on a graphics chip that has to be spared (low and minimal quality): shaders leave their finest work out */
  uThrift: { value: 0 },
}
