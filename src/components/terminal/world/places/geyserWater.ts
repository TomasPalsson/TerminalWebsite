import * as THREE from 'three'
import { MOON } from '../sky'
import { worldUniforms } from '../worldUniforms'
import { POOL, WATER } from './geyserLayout'
import { fogUniforms } from './springWater'

/**
 * The geyser's pool: a round sheet that the place moves by three numbers. `uWide` is how far the water reaches now
 * (the bowl narrows as it sinks), `uLevel` how far it stands above or below a full bowl, `uDome` how far the bubble
 * that comes before a burst has swelled. Deep blue over the pipe, turquoise to the rim; the dome is glassy and pale.
 */

/** How high the bubble stands over the pool at the moment it bursts, metres */
export const BUBBLE = 1.25

/** A disc of rings: `uv.x` is how far to the edge (0 middle, 1 edge), `uv.y` the angle */
export function poolSheet(rings = 12, sides = 40): THREE.BufferGeometry {
  const [pos, uv, index]: number[][] = [[], [], []]
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2
      pos.push(Math.cos(a) * (r / rings), 0, Math.sin(a) * (r / rings))
      uv.push(r / rings, a)
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sides; s++) {
      const a = r * (sides + 1) + s
      index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  // The dome rises out of the sheet: the ball round it has to hold that too
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, WATER, 0), POOL.r + BUBBLE + 0.5)
  return g
}

const VERT = /* glsl */ `
  #include <fog_pars_vertex>
  uniform float uTime, uWide, uLevel, uDome;
  varying vec2 vP;
  varying float vT;
  varying vec3 vWorld;
  varying vec3 vOut;

  float lift(float k) {
    // A bubble: steep at its edge, round on top, and trembling as it grows
    float ball = pow(max(1.0 - k * k, 0.0), 0.62);
    return ${BUBBLE.toFixed(2)} * uDome * ball * (1.0 + 0.05 * sin(uTime * 23.0 + k * 9.0) * uDome);
  }

  void main() {
    vT = uv.x;
    vec2 dir = position.xz;
    vec3 at = vec3(dir.x * uWide, ${WATER.toFixed(3)} + uLevel + lift(uv.x), dir.y * uWide);
    // Which way the dome's skin faces, from its slope
    float e = 0.02;
    float slope = (lift(min(uv.x + e, 1.0)) - lift(max(uv.x - e, 0.0))) / (2.0 * e * uWide);
    vec2 away = uv.x > 0.001 ? normalize(dir) : vec2(0.0);
    vOut = normalize(vec3(-away.x * slope, 1.0, -away.y * slope));
    vP = at.xz;
    vWorld = (modelMatrix * vec4(at, 1.0)).xyz;
    vec4 mvPosition = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const FRAG = /* glsl */ `
  #include <fog_pars_fragment>
  uniform float uTime, uDome, uLevel;
  uniform vec3 uTint, uMoon;
  varying vec2 vP;
  varying float vT;
  varying vec3 vWorld;
  varying vec3 vOut;

  void main() {
    float t = uTime;
    // Water welling up out of the pipe pushes the surface about
    vec2 q = vP * 3.0 + 0.6 * vec2(sin(vP.y * 4.0 + t * 0.9), cos(vP.x * 3.6 - t * 0.7));
    float boil = sin(q.x + t * 1.3) * sin(q.y - t * 1.1);
    vec3 n = normalize(vOut + vec3(boil * 0.12 * cos(q.x), 0.0, boil * 0.12 * cos(q.y)) * (1.0 - uDome * 0.7));
    vec3 v = normalize(cameraPosition - vWorld);
    float deep = smoothstep(0.85, 0.12, vT);
    vec3 col = mix(vec3(0.05, 0.36, 0.38), vec3(0.0, 0.05, 0.14), deep);
    col = mix(col, vec3(0.1, 0.5, 0.52), 0.25 * (0.5 + 0.5 * boil) * (0.3 + deep));
    // The dome is the same water stretched thin over steam: it lights up from inside, palest where it is thinnest
    float skin = uDome * smoothstep(1.0, 0.25, vT);
    col = mix(col, vec3(0.2, 0.72, 0.72), skin * 0.8) * (1.0 + skin * 0.6);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 r = reflect(-v, n);
    vec3 sky = uTint * (0.9 + 0.4 * sin(r.x * 6.0 + r.z * 4.0 + t * 0.2)) * 1.2 + vec3(0.02, 0.05, 0.1);
    col = mix(col, sky * 0.6, fres * 0.5);
    col += vec3(0.85, 0.93, 1.0) * pow(max(dot(r, uMoon), 0.0), mix(200.0, 60.0, uDome)) * 3.0;
    // A pale line where water meets sinter; none while it has sunk away from the rim
    col += vec3(0.2, 0.42, 0.4) * smoothstep(0.9, 0.99, vT) * 0.3 * smoothstep(-0.25, 0.0, uLevel);
    col *= 1.0 - 0.45 * smoothstep(0.0, -1.0, uLevel);
    gl_FragColor = vec4(col * 0.62, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

export type PoolState = { uWide: { value: number }; uLevel: { value: number }; uDome: { value: number } }

/** The pool's material, and the three numbers that move it */
export function poolMaterial(): { material: THREE.ShaderMaterial; state: PoolState } {
  const state: PoolState = { uWide: { value: POOL.r }, uLevel: { value: 0 }, uDome: { value: 0 } }
  const uniforms = { uTime: worldUniforms.uTime, uTint: worldUniforms.uAuroraTint, uMoon: { value: MOON }, ...state, ...fogUniforms() }
  return { material: new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, fog: true }), state }
}

/** Stands the pool: how far it has sunk or risen against a full bowl, how wide the bowl is there, how far the dome has swelled */
export function stand(state: PoolState, level: number, wide: number, dome: number): void {
  state.uLevel.value = level
  state.uWide.value = wide
  state.uDome.value = dome
}
