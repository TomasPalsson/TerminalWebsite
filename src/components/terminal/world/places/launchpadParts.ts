import * as THREE from 'three'
import { box, lathe, rod, type Part } from '../../room/geometry'
import { worldUniforms } from '../worldUniforms'

const HULL = '#e9edf0'
const GREEN = '#22c55e'
const DARK = '#1b1e23'
const STEEL = '#6d737b'
const SNOW = '#dfe9f5'

/** Height of the engine's mouth above the rocket's origin; the hull stands on its legs above that */
export const NOZZLE = 0.15
/** The porthole's middle, for the glow behind it */
export const PORTHOLE: [number, number, number] = [0, 6.1, 0.93]

/** A fin swept back from the hull: drawn flat in z (out) and y (up), then given a little thickness */
const FIN = (() => {
  const outline = new THREE.Shape([[0.85, 3.4], [0.85, 1.2], [1.9, 0.15], [2.05, 0.15], [1.9, 1.3]].map(([z, y]) => new THREE.Vector2(z, y)))
  const g = new THREE.ExtrudeGeometry(outline, { depth: 0.07, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 })
  // The shape lies in x/y: turn it so x becomes outward z, and centre its thickness on the plane
  return g.translate(0, 0, -0.035).rotateY(-Math.PI / 2)
})()

const band = (y: number, h: number, r: number): Part => ({ shape: rod(r, h, 48), color: GREEN, at: [0, y, 0] })

/** TAP-1: white hull, green bands, four dark fins, a bell underneath. Its feet are at y = 0. */
export function rocketParts(): Part[] {
  const fins = [0, 1, 2, 3].map((i): Part => {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    return { shape: FIN, color: DARK, turn: [0, a, 0] }
  })
  const legs = [0, 1, 2, 3].map((i): Part => {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    return { shape: rod(0.06, 1.5, 8), color: STEEL, at: [Math.sin(a) * 1.15, 0.7, Math.cos(a) * 1.15], turn: [Math.cos(a) * -0.45, 0, Math.sin(a) * 0.45] }
  })
  return [
    { shape: lathe([[0, 1.1], [0.88, 1.1], [0.94, 1.5], [0.94, 7.2], [0.82, 8.3], [0.55, 9.2], [0.2, 9.9], [0, 10.05]], 48), color: HULL },
    { shape: lathe([[0.3, 1.12], [0.42, 0.7], [0.62, NOZZLE + 0.1], [0.66, NOZZLE]], 32), color: DARK },
    band(2.0, 0.22, 0.955),
    band(7.0, 0.1, 0.955),
    { shape: lathe([[0, 9.85], [0.22, 9.85], [0.12, 10.2], [0, 10.25]], 24), color: GREEN },
    { shape: rod(0.4, 0.08, 32), color: DARK, at: [PORTHOLE[0], PORTHOLE[1], PORTHOLE[2] - 0.02], turn: [Math.PI / 2, 0, 0] },
    ...fins,
    ...legs,
  ]
}

/** The pad: a round slab with snow on it, a trench for the flame, and a lattice tower beside */
export function padParts(): Part[] {
  const tower: Part[] = []
  const [tx, tz, top] = [3.4, 0, 12]
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) tower.push({ shape: rod(0.06, top, 6), color: STEEL, at: [tx + x, top / 2, tz + z] })
  for (let y = 1; y < top; y += 1.5) {
    tower.push({ shape: box(1.3, 0.06, 0.06), color: STEEL, at: [tx, y, tz - 0.6] }, { shape: box(1.3, 0.06, 0.06), color: STEEL, at: [tx, y, tz + 0.6] })
    tower.push({ shape: box(0.06, 0.06, 1.3), color: STEEL, at: [tx - 0.6, y + 0.75, tz] }, { shape: box(0.06, 0.06, 1.3), color: STEEL, at: [tx + 0.6, y + 0.75, tz] })
  }
  tower.push({ shape: box(2.4, 0.1, 0.5), color: STEEL, at: [tx - 1.5, 7, tz] }, { shape: box(1.6, 0.12, 1.6), color: DARK, at: [tx, top, tz] })
  return [
    { shape: rod(6, 0.5, 48), color: '#3b3f45', at: [0, 0.05, 0] },
    { shape: rod(5.95, 0.04, 48), color: SNOW, at: [0, 0.31, 0] },
    { shape: box(2.2, 0.06, 2.2), color: '#101215', at: [0, 0.33, 0] },
    ...[0, 1, 2, 3].map((i): Part => ({ shape: box(0.25, 0.02, 1.1), color: GREEN, at: [Math.sin(i * 1.57) * 4.6, 0.34, Math.cos(i * 1.57) * 4.6], turn: [0, i * 1.57, 0] })),
    ...tower,
  ]
}

/** Flame for the engine: a cone that flickers, white at the root, orange then gone at the tip. `uThrust` 0..1. */
export function flameMaterial(thrust: { value: number }) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: worldUniforms.uTime, uThrust: thrust },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime, uThrust;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.xz *= 1.0 + 0.08 * sin(uTime * 40.0 + p.y * 3.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime, uThrust;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        // The cone hangs tip down: its base, at the nozzle, is uv.y = 0
        float along = vUv.y;
        float flick = hash(vec2(floor(vUv.x * 18.0), floor(uTime * 30.0 + along * 6.0)));
        float body = smoothstep(1.0, 0.15, along + flick * 0.25 * along);
        vec3 col = mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.45, 0.1), smoothstep(0.05, 0.5, along));
        col = mix(col, vec3(0.5, 0.15, 0.6), smoothstep(0.55, 1.0, along));
        gl_FragColor = vec4(col * body * uThrust * 2.2, 1.0);
      }`,
  })
}
