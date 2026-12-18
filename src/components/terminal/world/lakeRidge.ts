import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seededRandom } from '../random'
import { edgeAt } from './ice'
import { WORLD_SKY } from './sky'
import { worldUniforms } from './worldUniforms'

/**
 * Pressure ridges: where the sheet grew in the cold and had nowhere to go, it broke along a line and the plates
 * rode up over each other. Two short ones, on the shores nobody arrives by (the cabin lies north, the sledge run
 * comes in from the west). Only to look at: they stop nobody.
 */
export const RIDGES: { from: number; to: number; out: number }[] = [
  { from: 0.35, to: 0.95, out: 0.71 },
  { from: 1.75, to: 2.45, out: 0.68 },
]
/** A plate every so many metres along a ridge */
const STEP = 0.3

export type Plate = { x: number; z: number; w: number; d: number; thick: number; yaw: number; tip: number; up: number }

/** The plates of every ridge, in the lake's own space: its middle at the origin, the ice at y = 0 */
export function ridgePlates(): Plate[] {
  const random = seededRandom(71)
  return RIDGES.flatMap(({ from, to, out }) => {
    const plates: Plate[] = []
    for (let a = from; a < to; a += STEP / (edgeAt(a) * out)) {
      const r = edgeAt(a) * (out + 0.012 * Math.sin(a * 23))
      // Thickest in the middle of its run, dying away into a crack at either end
      const body = Math.sin((Math.PI * (a - from)) / (to - from)) ** 0.6
      const side = random() < 0.5 ? -1 : 1
      const off = side * (0.08 + random() * 0.2)
      plates.push({
        x: Math.cos(a) * (r + off),
        z: Math.sin(a) * (r + off),
        w: (0.4 + random() * 0.6) * (0.5 + 0.5 * body),
        d: (0.35 + random() * 0.5) * (0.5 + 0.5 * body),
        thick: 0.07 + random() * 0.09,
        // Lying along the ridge, give or take, and tipped up towards its line from whichever side it came
        yaw: -a + Math.PI / 2 + (random() - 0.5) * 0.9,
        tip: -side * (0.3 + random() * 0.7) * Math.max(body, 0.35),
        up: random() * 0.05 * body,
      })
    }
    return plates
  })
}

const [MOVE, TURN, SPOT, SIZE] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()]
const EULER = new THREE.Euler()

/** One plate: a slab broken off anyhow, five- or six-cornered and none of them alike; `aEdge` is 1 along its broken rim, where the light comes through */
function plateGeometry({ x, z, w, d, thick, yaw, tip, up }: Plate, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed * 3 + 11)
  const corners = 5 + (seed % 2)
  const g = new THREE.CylinderGeometry(0.5, 0.5, thick, corners).toNonIndexed()
  const p = g.attributes.position
  const reach = Array.from({ length: corners }, () => 0.7 + random() * 0.65)
  const edge = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const far = Math.hypot(p.getX(i), p.getZ(i)) > 0.1
    const corner = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / (Math.PI * 2)) * corners + corners) % corners
    const k = far ? reach[corner] : 0
    // Thinner towards one side, as a sheet is that broke where it was weakest
    p.setXYZ(i, p.getX(i) * k * w, p.getY(i) * (1 - 0.5 * p.getX(i) * k), p.getZ(i) * k * d)
    edge[i] = Math.abs(g.attributes.normal.getY(i)) < 0.5 ? 1 : 0
  }
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 1))
  g.deleteAttribute('uv')
  // Tipped about the edge it rests on, so that edge stays in the ice
  const lift = Math.abs(Math.sin(tip)) * d * 0.5
  g.applyMatrix4(MOVE.compose(SPOT.set(x, lift * 0.75 + up - 0.01, z), TURN.setFromEuler(EULER.set(tip, yaw, 0, 'YXZ')), SIZE.set(1, 1, 1)))
  return g
}

/** Snow the wind has packed against a plate's foot */
function driftGeometry({ x, z, w, yaw }: Plate, seed: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed()
  g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1))
  g.deleteAttribute('uv')
  const wide = 0.45 + w * 0.6 + (seed % 3) * 0.08
  return g.applyMatrix4(MOVE.compose(SPOT.set(x, -0.012, z), TURN.setFromEuler(EULER.set(0, yaw, 0, 'YXZ')), SIZE.set(wide, 0.06 + (seed % 4) * 0.015, wide * 0.6)))
}

/** Every plate and every other one's drift, as one shape */
export function ridgeGeometry(): THREE.BufferGeometry {
  const plates = ridgePlates()
  const drifts = plates.filter((_, i) => i % 2 === 0).map(driftGeometry)
  const g = mergeGeometries([...plates.map(plateGeometry), ...drifts])
  g.computeVertexNormals()
  return g
}

const VERT = /* glsl */ `
  attribute float aEdge;
  varying vec3 vWorld, vOut;
  varying float vEdge;
  void main() {
    vEdge = aEdge;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vOut = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
/** Broken ice: the sky on its faces, the lake's own green coming through its broken rims, snow on whatever lies flat enough */
const FRAG = /* glsl */ `
  varying vec3 vWorld, vOut;
  varying float vEdge;
  uniform vec3 uAuroraTintIce;
  ${WORLD_SKY}
  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    vec3 n = normalize(vOut);
    vec3 r = reflect(ray, n);
    r.y = abs(r.y) + 0.003;
    float fresnel = 0.06 + 0.94 * pow(1.0 - max(dot(-ray, n), 0.0), 4.0);
    float flaw = noise(vWorld.xz * 9.0 + vWorld.y * 14.0);
    vec3 body = (vec3(0.012, 0.035, 0.045) + uAuroraTintIce * 0.035) * (0.55 + 0.9 * flaw);
    // A broken rim is full of cracks and white with them; the light inside comes out there
    vec3 rim = (vec3(0.05, 0.1, 0.12) + uAuroraTintIce * 0.07) * (0.5 + 0.9 * noise(vWorld.xz * 40.0 + vWorld.y * 60.0));
    // Broken and frosted, it throws back far less of the sky than the sheet does
    vec3 col = heavens(normalize(r)) * fresnel * 0.3 + mix(body, rim, vEdge) * (1.0 - fresnel);
    float lying = smoothstep(0.35, 0.7, n.y + (noise(vWorld.xz * 6.0) - 0.5) * 0.5) * (1.0 - 0.7 * vEdge);
    vec3 snow = (vec3(0.16, 0.21, 0.29) + uAuroraTintIce * 0.11) * (0.85 + 0.3 * noise(vWorld.xz * 5.0));
    gl_FragColor = vec4(mix(col, snow, lying * 0.92), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const ridgeMaterial = () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...worldUniforms, uAuroraTintIce: worldUniforms.uAuroraTint } })
