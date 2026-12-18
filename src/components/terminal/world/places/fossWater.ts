import * as THREE from 'three'
import { SEA_LEVEL, groundAt } from '../terrain'
import { worldUniforms } from '../worldUniforms'
import { BROOK, FALL, OUTFLOW, POOL, TOP, WATER, fallAt } from './fossLayout'
import { fogUniforms } from './springWater'

/**
 * All the waterfall's live water as one sheet and one shader: the brook down the hill and across the bench, the
 * fall itself (two skins of it, one a hand before the other), the pool it has dug, and the run from that to the
 * sea. Every corner knows how far across the flow it is, how many seconds downstream of the lip, and which of
 * the three it belongs to (`aFlow`); the shader slides its streaks along by the clock, so the water falls as fast
 * as water does, and freezes the brook's edges and the pool's rim.
 */

export const [RUN, CURTAIN, STILL] = [0, 1, 2]
type Knot = { at: [number, number, number]; half: number; along: number }
type Sheet = { pos: number[]; flow: number[]; index: number[] }

/** A strip `across` quads wide along these knots, laid flat across the flow */
function strip(to: Sheet, knots: Knot[], kind: number, across = 4): void {
  const base = to.pos.length / 3
  knots.forEach((knot, n) => {
    const [a, b] = [knots[Math.max(0, n - 1)].at, knots[Math.min(knots.length - 1, n + 1)].at]
    const long = Math.hypot(b[0] - a[0], b[2] - a[2])
    // Falling water has no course on the map: it is as wide as the lip it left
    const [sx, sz] = kind === CURTAIN || long < 1e-4 ? [1, 0] : [-(b[2] - a[2]) / long, (b[0] - a[0]) / long]
    for (let k = 0; k <= across; k++) {
      const side = (k / across) * 2 - 1
      to.pos.push(knot.at[0] + sx * side * knot.half, knot.at[1], knot.at[2] + sz * side * knot.half)
      to.flow.push(side, knot.along, kind)
    }
  })
  for (let n = 0; n + 1 < knots.length; n++) {
    for (let k = 0; k < across; k++) {
      const a = base + n * (across + 1) + k
      to.index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2)
    }
  }
}

/** A course as knots every half metre or so: `height` says how high the water lies at a spot, `end` when (seconds from the lip) its last knot is */
function course(points: [number, number, number][], height: (x: number, z: number) => number, speed: number, end: number): Knot[] {
  const knots: Knot[] = []
  let long = 0
  for (let n = 0; n + 1 < points.length; n++) {
    const [a, b] = [points[n], points[n + 1]]
    const span = Math.hypot(b[0] - a[0], b[1] - a[1])
    const steps = Math.ceil(span / 0.5)
    for (let k = n ? 1 : 0; k <= steps; k++) {
      const t = k / steps
      const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      knots.push({ at: [x, height(x, z), z], half: a[2] + (b[2] - a[2]) * t, along: long + span * t })
    }
    long += span
  }
  return knots.map((knot) => ({ ...knot, along: end - (long - knot.along) / speed }))
}

/** The fall: `skin` 0 is the body of it, 1 a thinner sheet thrown a little further */
function curtain(skin: number): Knot[] {
  return Array.from({ length: 25 }, (_, n) => {
    const t = (n / 24) * (FALL + 0.04)
    const [x, y, z] = fallAt(t, 0)
    return { at: [x, y + 0.02, z - skin * (0.1 + 0.14 * t)], half: WATER.half * (1 + 0.16 * t) * (skin ? 0.8 : 1), along: t + skin * 3.7 }
  })
}

/** The pool: a round sheet, `aFlow` = [how far to its rim 0..1, the angle, STILL] */
function pool(to: Sheet, rings = 9, sides = 36): void {
  const base = to.pos.length / 3
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2
      // The last ring is the edge of the ice turned down into the snow, so that the sheet never ends in the air
      const [out, down] = r === rings ? [POOL.r + 0.12, 0.45] : [(POOL.r * r) / (rings - 1), 0]
      to.pos.push(POOL.x + Math.cos(a) * out, POOL.y - down, POOL.z + Math.sin(a) * out)
      to.flow.push(Math.min(1, r / (rings - 1)), a, STILL)
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = base + r * (sides + 1) + s
      to.index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1)
    }
  }
}

export function waterGeometry(): THREE.BufferGeometry {
  const sheet: Sheet = { pos: [], flow: [], index: [] }
  strip(sheet, course(BROOK, (x, z) => Math.max(groundAt(x, z), TOP) + 0.05, WATER.run, 0), RUN)
  strip(sheet, curtain(0), CURTAIN, 8)
  strip(sheet, curtain(1), CURTAIN, 6)
  pool(sheet)
  strip(sheet, course(OUTFLOW, (x, z) => Math.max(SEA_LEVEL + 0.03, Math.min(POOL.y, groundAt(x, z) + 0.07)), 1.2, FALL + 6), RUN)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(sheet.pos, 3))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(sheet.flow, 3))
  g.setIndex(sheet.index)
  g.computeBoundingSphere()
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  attribute vec3 aFlow;
  varying vec3 vFlow;
  varying vec3 vWorld;
  void main() {
    vFlow = aFlow;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

/** Where the fall strikes the pool */
const STRIKE = fallAt(FALL, 0)

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime, uThrift;
  uniform vec3 uTint;
  varying vec3 vFlow;
  varying vec3 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Ice as the frost leaves it on moving water: white and grainy, bluer where it is thick
  vec3 ice(vec2 p) {
    return mix(vec3(0.34, 0.5, 0.62), vec3(0.62, 0.74, 0.84), noise(p * 5.0)) * (0.8 + 0.3 * noise(p * 23.0)) + uTint * 0.12;
  }

  void main() {
    float t = uTime;
    vec3 col;
    float alpha = 1.0;
    if (vFlow.z < 0.5) {
      // Running water between frozen edges: dark, with the moon on every ripple that comes down it
      float side = abs(vFlow.x);
      float frozen = smoothstep(0.5, 0.72, side + (noise(vWorld.xz * 2.6) - 0.5) * 0.5);
      float ripple = noise(vec2(vFlow.x * 3.0, (vFlow.y - t) * 3.2));
      float fine = uThrift > 0.5 ? 0.5 : noise(vec2(vFlow.x * 9.0 + 4.0, (vFlow.y - t * 1.3) * 8.0));
      col = vec3(0.015, 0.06, 0.09) + (vec3(0.5, 0.66, 0.8) + uTint * 0.3) * smoothstep(0.55, 0.95, ripple * 0.7 + fine * 0.4) * 0.8;
      col = mix(col, ice(vWorld.xz), frozen);
      alpha = smoothstep(1.0, 0.86, side + (noise(vWorld.xz * 6.0) - 0.5) * 0.2);
    } else if (vFlow.z < 1.5) {
      // Falling: glassy as it bends over the lip, torn into white ropes as it gathers speed, with holes lower down
      float fallen = vFlow.y;
      float s = fallen - t;
      float rope = noise(vec2(vFlow.x * 9.0 + floor(vFlow.y / 3.7) * 5.0, s * 2.4));
      float fine = uThrift > 0.5 ? 0.5 : noise(vec2(vFlow.x * 31.0, s * 6.5));
      float white = smoothstep(0.03, 0.42, fract(fallen / 3.7) * 3.7);
      float body = smoothstep(1.02, 0.5, abs(vFlow.x) + (rope - 0.5) * 0.55 * white);
      float torn = mix(1.0, smoothstep(0.2, 0.62, rope * 0.75 + fine * 0.45), white * 0.72);
      col = mix(vec3(0.05, 0.22, 0.28), vec3(0.66, 0.8, 0.94) + uTint * 0.25, white * (0.45 + 0.55 * rope)) * (0.8 + 0.4 * fine);
      alpha = body * torn * mix(0.82, 0.95, white);
    } else {
      // The pool: churned white where the fall strikes, rings going out from that, and a rim of ice the spray has not reached
      vec2 p = vWorld.xz;
      float d = distance(p, vec2(${STRIKE[0].toFixed(2)}, ${STRIKE[2].toFixed(2)}));
      float churn = noise(p * 3.2 + vec2(0.0, t * 1.4)) * 0.6 + noise(p * 8.0 - vec2(t * 2.0, 0.0)) * 0.4;
      float foam = smoothstep(1.1, 0.3, d * (0.8 + 0.5 * noise(p * 1.9 + t * 0.3)) + (churn - 0.5) * 1.4);
      float rings = (0.5 + 0.5 * sin(d * 6.5 - t * 4.5)) * exp(-d * 0.55);
      col = vec3(0.008, 0.04, 0.06) + (vec3(0.4, 0.6, 0.72) + uTint * 0.3) * (rings * 0.22 + smoothstep(0.6, 0.9, churn) * 0.1);
      col = mix(col, vec3(0.62, 0.76, 0.88) * (0.6 + 0.5 * churn), foam * (0.55 + 0.45 * smoothstep(0.35, 0.6, churn)));
      // No ice where the water goes out to the sea
      float out_ = smoothstep(0.75, 0.97, dot(normalize(p - vec2(${POOL.x.toFixed(2)}, ${POOL.z.toFixed(2)})), normalize(vec2(${(OUTFLOW[0][0] - POOL.x).toFixed(2)}, ${(OUTFLOW[0][1] - POOL.z).toFixed(2)}))));
      float frozen = smoothstep(0.6, 0.74, vFlow.x + (noise(p * 1.7) - 0.5) * 0.3 - foam * 0.6 - out_ * 0.5);
      col = mix(col, ice(p), frozen);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export function waterMaterial(): THREE.ShaderMaterial {
  const uniforms = { uTime: worldUniforms.uTime, uThrift: worldUniforms.uThrift, uTint: worldUniforms.uAuroraTint, ...fogUniforms() }
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true })
}

/** How far out from the lip the fall strikes the pool, for whoever needs to know where the spray is */
export const STRUCK = { x: STRIKE[0], y: POOL.y, z: STRIKE[2] } as const
