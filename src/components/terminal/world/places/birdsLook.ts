import * as THREE from 'three'

/** Where a scanned bird's head begins: the height of its neck, how soft the joint is, and the upright line the head turns about */
export type Neck = { y: number; soft: number; x: number; z: number }
export type Head = { uYaw: { value: number }; uNod: { value: number } }

/** Light from the sky caught along a bird's outline, so that a black bird can be told from a black night */
const RIM = 'vec3(0.34, 0.5, 0.56)'

const TURN_NORMAL = /* glsl */ `
  #include <beginnormal_vertex>
  float headK = smoothstep(uNeck.y - uNeck.w, uNeck.y + uNeck.w, position.y);
  vec2 nod = vec2(cos(uNod * headK), sin(uNod * headK));
  vec2 yaw = vec2(cos(uYaw * headK), sin(uYaw * headK));
  objectNormal.yz = vec2(nod.x * objectNormal.y - nod.y * objectNormal.z, nod.y * objectNormal.y + nod.x * objectNormal.z);
  objectNormal.xz = vec2(yaw.x * objectNormal.x + yaw.y * objectNormal.z, yaw.x * objectNormal.z - yaw.y * objectNormal.x);
`

const TURN_POSITION = /* glsl */ `
  #include <begin_vertex>
  vec3 fromNeck = transformed - uNeck.xyz;
  fromNeck.yz = vec2(nod.x * fromNeck.y - nod.y * fromNeck.z, nod.y * fromNeck.y + nod.x * fromNeck.z);
  fromNeck.xz = vec2(yaw.x * fromNeck.x + yaw.y * fromNeck.z, yaw.x * fromNeck.z - yaw.y * fromNeck.x);
  transformed = fromNeck + uNeck.xyz;
`

const rimOf = (rim: number, lift: number) => /* glsl */ `
  #include <emissivemap_fragment>
  float birdEdge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
  float birdUp = inverseTransformDirection(normal, viewMatrix).y;
  totalEmissiveRadiance += ${RIM} * birdEdge * ${rim.toFixed(3)} * (0.3 + 0.7 * smoothstep(-0.7, 0.5, birdUp));
  totalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(3)};
`

/**
 * A fetched bird's own material, taught two things. `rim` is how strongly the sky lights its outline and `lift` how
 * much of its own colour shows with no light on it at all. With a `neck`, everything above it turns and nods by the
 * angles in the `head` that comes back: that is how a scan, which has no bones, looks round.
 */
export function birdMaterial(from: THREE.Material, { neck, rim = 0.5, lift = 0.02 }: { neck?: Neck; rim?: number; lift?: number }): { material: THREE.MeshStandardMaterial; head: Head } {
  const material = (from as THREE.MeshStandardMaterial).clone()
  const head: Head = { uYaw: { value: 0 }, uNod: { value: 0 } }
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', rimOf(rim, lift))
    if (!neck) return
    Object.assign(shader.uniforms, head, { uNeck: { value: new THREE.Vector4(neck.x, neck.y, neck.z, neck.soft) } })
    shader.vertexShader = `uniform float uYaw;\nuniform float uNod;\nuniform vec4 uNeck;\n${shader.vertexShader}`
      .replace('#include <beginnormal_vertex>', TURN_NORMAL)
      .replace('#include <begin_vertex>', TURN_POSITION)
  }
  material.customProgramCacheKey = () => `bird-${neck ? 'neck' : 'whole'}-${rim}-${lift}`
  return { material, head }
}
