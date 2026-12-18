import * as THREE from 'three'

/**
 * How a ptarmigan looks. The model is a scan of a mounted ruffed grouse (see scripts/creatures.mjs): the right
 * shape, the wrong colours and no bones. Here it is turned into a rjúpa in winter, white all over but for a black
 * tail, beak and a stripe through the eye, and it is bent in the vertex shader: head down to peck, head round to
 * look, legs folded away to crouch. It stands on y = 0 facing +z, 0.3 m to the crown.
 */

/** The joints it bends about, in its own metres: where the legs meet the body, and the root of the neck */
export const HIP = new THREE.Vector3(0, 0.068, 0.035)
export const NECK = new THREE.Vector3(0, 0.2, 0.06)
/** The middle of the body, which it turns about on the wing, and how far the mount leans back from lying level */
export const MIDDLE = new THREE.Vector3(0, 0.14, 0)
export const UPRIGHT = 0.8
/** Radians the whole body tips forward at the bottom of a peck, and the neck bends on top of that */
export const TIP = 0.72
export const STOOP = 0.95

const vec = (v: THREE.Vector3) => `vec3(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`

/** `aPose` is one bird's own: x head down 0..1, y head turned (radians), z legs folded 0..1. `w` is 1 for a point, 0 for a direction. */
const BEND = /* glsl */ `
  attribute vec3 aPose;
  vec3 rjupaAboutX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
  vec3 rjupaAboutY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
  vec3 rjupaBend(vec3 p, vec3 from, float w) {
    float headK = smoothstep(0.2, 0.25, from.y);
    float neckK = smoothstep(0.165, 0.24, from.y);
    float legK = (1.0 - smoothstep(${(HIP.y - 0.014).toFixed(3)}, ${(HIP.y + 0.004).toFixed(3)}, from.y)) * smoothstep(-0.05, -0.02, from.z);
    vec3 neck = ${vec(NECK)} * w;
    vec3 hip = ${vec(HIP)} * w;
    p = rjupaAboutY(p - neck, aPose.y * headK) + neck;
    p = rjupaAboutX(p - neck, aPose.x * ${STOOP.toFixed(2)} * neckK) + neck;
    // Crouched, the head is drawn down into the shoulders, the feathers are let out and the legs are gone
    p.y -= aPose.z * 0.035 * neckK * w;
    p.xz *= 1.0 + 0.08 * aPose.z * (1.0 - neckK) * w;
    p.y = mix(p.y, hip.y - (hip.y - p.y) * (1.0 - aPose.z), legK * w);
    return rjupaAboutX(p - hip, aPose.x * ${TIP.toFixed(2)}) + hip;
  }
`

/** Where on the bird a fragment is, as it stood before it was bent: the paint goes by this */
const WHITE = /* glsl */ `
  #include <map_fragment>
  {
    float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    vec3 coat = mix(vec3(0.74, 0.8, 0.9), vec3(1.0), smoothstep(0.03, 0.3, grey));
    // The outer tail feathers are black; the white ones over them leave only the end of the fan showing
    float tail = smoothstep(-0.095, -0.12, vRjupa.z) * smoothstep(0.1, 0.06, vRjupa.y);
    // The mount looks to one side: the face is measured along the way the head points, the same on both cheeks
    vec3 head = vRjupa - uHead.xyz;
    head = vec3(abs(head.x * cos(uHead.w) - head.z * sin(uHead.w)), head.y, head.x * sin(uHead.w) + head.z * cos(uHead.w));
    float beak = smoothstep(0.022, 0.027, head.z) * smoothstep(0.016, 0.01, abs(head.y));
    // From the beak back through the eye, a little upwards, as the cock wears it
    vec2 from = vec2(0.001, 0.027);
    vec2 run = vec2(0.006, -0.035);
    float t = clamp(dot(head.yz - from, run) / dot(run, run), 0.0, 1.0);
    float stripe = smoothstep(0.0042, 0.0026, length(head.yz - from - run * t)) * smoothstep(0.006, 0.011, head.x);
    // And over the eye the cock's red comb, small in winter
    float comb = smoothstep(0.0045, 0.003, length(head.yz - vec2(0.0095, 0.008))) * smoothstep(0.006, 0.011, head.x);
    float dark = max(max(tail, beak), stripe);
    diffuseColor.rgb = mix(mix(coat, vec3(0.5, 0.05, 0.04), comb), vec3(0.025, 0.025, 0.03), dark);
  }
`

/** Its own colour shows a little with no light on it at all, as white feathers do over snow that throws the sky back up */
const lift = (strength: number) => /* glsl */ `
  #include <emissivemap_fragment>
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.62, 0.71, 0.8) * ${strength.toFixed(3)};
`

/** Teaches any material's vertex shader the bending; the depth one that draws its shadow has no normals to turn */
function bend(shader: { vertexShader: string }, normals: boolean) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${BEND}${normals ? 'varying vec3 vRjupa;\n' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed = rjupaBend(transformed, position, 1.0);${normals ? '\nvRjupa = position;' : ''}`)
  if (normals) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = rjupaBend(objectNormal, position, 0.0);')
}

/** The middle of the head in the model's own metres: the paint on the face is measured from it */
export const HEAD = new THREE.Vector3(-0.004, 0.272, 0.112)
/** The mount holds its head turned this far to one side (radians about y, towards -x) */
export const HEAD_YAW = -0.535

/** The plumage, and the material that draws the same bent bird into the moon's shadow map */
export function ptarmiganMaterials(map: THREE.Texture | null, glow = 0.1): { plumage: THREE.MeshStandardMaterial; shadow: THREE.MeshDepthMaterial } {
  const plumage = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0 })
  plumage.onBeforeCompile = (shader) => {
    bend(shader, true)
    shader.uniforms.uHead = { value: new THREE.Vector4(HEAD.x, HEAD.y, HEAD.z, HEAD_YAW) }
    shader.fragmentShader = `uniform vec4 uHead;\nvarying vec3 vRjupa;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', WHITE)
      .replace('#include <emissivemap_fragment>', lift(glow))
  }
  plumage.customProgramCacheKey = () => `rjupa-${glow}`
  const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  shadow.onBeforeCompile = (shader) => bend(shader, false)
  shadow.customProgramCacheKey = () => 'rjupa-shadow'
  return { plumage, shadow }
}

/** Where a wing is hinged, either side of the middle of the body as it lies level on the wing */
export const SHOULDER = new THREE.Vector3(0.045, 0.035, 0.03)
/** Shoulder to wing tip, metres: a rjúpa spans not quite 60 cm */
export const WING = 0.23
const [ALONG, ACROSS] = [6, 3]

/** Front and back edge of a wing at a share `u` of the way out: broad and round, as a grouse's is */
export const wingEdges = (u: number): [number, number] => [0.055 - 0.07 * u ** 2.2, -0.105 + 0.09 * u ** 3]

/**
 * A pair of wings lying flat and open, one each side, hinged at the shoulders. `aWing` tells the shader which side a
 * vertex is on (x, ±1), how far out along the wing (y, 0..1) and how far back from its front edge (z, 0..1); it
 * does the beating.
 */
export function wingGeometry(): THREE.BufferGeometry {
  const [positions, wing, index]: [number[], number[], number[]] = [[], [], []]
  for (const side of [-1, 1]) {
    const base = positions.length / 3
    for (let i = 0; i <= ALONG; i++) {
      const u = i / ALONG
      const [front, back] = wingEdges(u)
      for (let j = 0; j <= ACROSS; j++) {
        const v = j / ACROSS
        // Arched from front to back, as a wing is, and flatter towards the tip
        positions.push(side * (SHOULDER.x + u * WING), SHOULDER.y + 0.014 * Math.sin(Math.PI * v) * (1 - u), SHOULDER.z + front + (back - front) * v)
        wing.push(side, u, v)
      }
    }
    for (let i = 0; i < ALONG; i++) {
      for (let j = 0; j < ACROSS; j++) {
        const a = base + i * (ACROSS + 1) + j
        const [b, c, d] = [a + 1, a + ACROSS + 1, a + ACROSS + 2]
        // Wound so that both wings face up
        index.push(...(side > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** How far up (radians) a wing is at a point of its beat; the tip trails the root. Held stiff, it is bowed a little down. */
export const wingAngle = (beat: number, out: number, glide: number) => (Math.sin(beat - out * 0.9) * 1.0 + 0.12) * (1 - glide) + (-0.2 - 0.14 * out) * glide

/** `aFly` is one bird's own: x where in the beat, y wings spread 0..1, z held stiff 0..1 */
const FLAP = /* glsl */ `
  attribute vec3 aFly;
  attribute vec3 aWing;
  varying vec2 vWing;
  float rjupaWing() { return mix(sin(aFly.x - aWing.y * 0.9) + 0.12, -0.2 - 0.14 * aWing.y, aFly.z); }
`

/** The flight feathers drawn on: each a little darker along its shaft and where the next one lies over it */
const QUILLS = /* glsl */ `
  #include <map_fragment>
  {
    float feather = fract(vWing.x * 9.0 + vWing.y * 1.6);
    float shade = smoothstep(0.25, 0.9, vWing.y) * (0.16 * smoothstep(0.0, 0.5, feather) * smoothstep(1.0, 0.85, feather) + 0.1 * smoothstep(0.12, 0.0, feather));
    diffuseColor.rgb *= 1.0 - shade - 0.12 * smoothstep(0.35, 0.0, vWing.x);
  }
`

/** The wings: white, seen from both sides, swung about the shoulders; shut, they have no size at all and are not seen */
export function wingMaterial(glow = 0.1): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#f4f7fb', roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FLAP}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat up = rjupaWing();\nobjectNormal = vec3(-aWing.x * sin(up), cos(up), 0.0);')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vWing = aWing.yz;
        float reach = (abs(position.x) - ${SHOULDER.x.toFixed(3)}) * aFly.y;
        transformed.x = aWing.x * (${SHOULDER.x.toFixed(3)} + reach * cos(up));
        transformed.y += reach * sin(up);
        // Shutting, the wing draws back along the flank; shut, it is drawn in to nothing under the body's own feathers
        transformed.z -= (1.0 - aFly.y) * aWing.y * 0.1;
        transformed.yz = mix(vec2(${SHOULDER.y.toFixed(3)}, ${SHOULDER.z.toFixed(3)}), transformed.yz, min(1.0, aFly.y * 5.0));`
      )
    shader.fragmentShader = `varying vec2 vWing;\n${shader.fragmentShader}`.replace('#include <map_fragment>', QUILLS).replace('#include <emissivemap_fragment>', lift(glow))
  }
  material.customProgramCacheKey = () => `rjupa-wing-${glow}`
  return material
}
