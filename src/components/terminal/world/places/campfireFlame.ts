import * as THREE from 'three'
import { seededRandom } from '../../random'
import { FINISH, FOG_PARS, FOG_VERT, NOISE, fireUniforms, glowing } from './campfireShaders'

/** A big soft glow standing over the fire, always facing the camera: the light the flames scatter in the cold air */
function addHalo(positions: number[], uvs: number[], sheet: number[], off: number[], dirs: number[], index: number[]) {
  const base = positions.length / 3
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    positions.push((i - 0.5) * 3.4, 0.2 + j * 2.6, 0)
    uvs.push(i, j)
    // Flag 2 in the facing slot says halo
    sheet.push(0.5, 2, 1, 0.5)
    off.push(0, 0)
    dirs.push(0, 0)
  }
  index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
}

const SHEETS = 13
const SEGMENTS = 14

/**
 * Flame sheets for one draw call. Most are tall strips crossed at different angles round the middle, so every side
 * sees tongues with depth; a few are strips that turn to face the camera, so the heart never goes thin edge-on.
 * aSheet: seed, faces camera, speed, brightness. aOff: where a camera-facing strip stands. aDir: which way a strip is wide.
 */
export function flameGeometry(): THREE.BufferGeometry {
  const random = seededRandom(77)
  const positions: number[] = []
  const uvs: number[] = []
  const sheet: number[] = []
  const off: number[] = []
  const dirs: number[] = []
  const index: number[] = []
  const strips = SHEETS + 3
  for (let s = 0; s < strips; s++) {
    const faces = s >= SHEETS
    const turn = (s / SHEETS) * Math.PI * 1.7 + (random() - 0.5) * 0.5
    const spread = faces ? 0.05 + random() * 0.1 : random() * random() * 0.45 + 0.03
    const around = random() * Math.PI * 2
    const [ox, oz] = [Math.sin(around) * spread, Math.cos(around) * spread]
    // The middle burns tallest; tongues at the rim lick lower and lean outward
    const tall = faces ? 0.7 + random() * 0.35 : 0.6 + (1 - spread / 0.45) * 0.75 + random() * 0.3
    const wide = faces ? 0.9 + random() * 0.4 : 0.85 + random() * 0.6
    const base = positions.length / 3
    for (let j = 0; j <= SEGMENTS; j++)
      for (const i of [0, 1]) {
        const v = j / SEGMENTS
        const x = (i - 0.5) * wide
        const bend = v * v * spread * 0.8
        if (faces) positions.push(x, v * tall, 0)
        else positions.push(ox + Math.cos(turn) * x + Math.sin(around) * bend, v * tall, oz - Math.sin(turn) * x + Math.cos(around) * bend)
        uvs.push(i, v)
        sheet.push(random(), faces ? 1 : 0, 0.8 + random() * 0.5, faces ? 0.65 : 0.5 + random() * 0.25)
        off.push(faces ? ox : 0, faces ? oz : 0)
        dirs.push(faces ? 0 : Math.cos(turn), faces ? 0 : -Math.sin(turn))
      }
    for (let j = 0; j < SEGMENTS; j++) {
      const a = base + j * 2
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  addHalo(positions, uvs, sheet, off, dirs, index)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('aSheet', new THREE.Float32BufferAttribute(sheet, 4))
  g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 2))
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dirs, 2))
  g.setIndex(index)
  return g
}

const VERT = /* glsl */ `
  attribute vec4 aSheet;
  attribute vec2 aOff;
  attribute vec2 aDir;
  uniform float uTime;
  uniform float uFlare;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying vec4 vSheet;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vSheet = aSheet;
    float t = uTime * aSheet.z + aSheet.x * 31.0;
    vec3 p = position;
    p.y *= (1.0 + uFlare * 0.8) * (0.93 + 0.08 * sin(t * 3.1) + 0.05 * sin(t * 7.3));
    p.x *= 1.0 + uFlare * 0.3;
    vec3 world = (modelMatrix * vec4(p, 1.0)).xyz;
    vec3 side = vec3(aDir.x, 0.0, aDir.y);
    if (aSheet.y > 0.5) {  // faces camera or halo
      // Turns about its upright axis to face the camera
      vec3 c = (modelMatrix * vec4(aOff.x, 0.0, aOff.y, 1.0)).xyz;
      vec3 to = cameraPosition - c;
      side = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-4, 0.0, 0.0));
      world = c + side * p.x + vec3(0.0, p.y, 0.0);
    }
    float lean = uv.y * uv.y;
    // Each tongue writhes in its own plane: a slow S, and a quicker flutter nearer the tip
    float sway = uv.y * (0.13 * sin(t * 1.7 + aSheet.x * 40.0 + uv.y * 2.6) + 0.07 * sin(t * 3.9 + aSheet.x * 17.0 + uv.y * 5.1)) * (1.0 + uFlare * 0.6);
    world += side * sway;
    world.xz += uWind * 0.12 * lean * (1.0 + uFlare);
    world.x += (sin(t * 2.3) + 0.5 * sin(t * 5.1 + 1.0)) * 0.05 * lean;
    world.z += (cos(t * 1.9) + 0.5 * sin(t * 4.3)) * 0.05 * lean;
    vec4 mv = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    ${FOG_VERT}
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uFlare;
  uniform float uHeat;
  varying vec2 vUv;
  varying vec4 vSheet;
  ${NOISE}
  ${FOG_PARS}
  void main() {
    if (vSheet.y > 1.5) {
      float g = pow(max(0.0, 1.0 - length((vUv - vec2(0.5, 0.33)) * vec2(1.0, 0.62)) * 2.0), 2.6);
      float flick = 0.8 + 0.2 * sin(uTime * 7.0) * sin(uTime * 2.3);
      gl_FragColor = vec4(vec3(1.0, 0.42, 0.1) * g * 0.2 * uHeat * flick * (1.0 + uFlare * 0.6) * (1.0 - fogAmount()), 1.0);
      ${FINISH}
      return;
    }
    float y = vUv.y;
    float t = uTime * vSheet.z;
    float xc = (vUv.x - 0.5) * 2.0;
    // Streaks of hotter and cooler gas climbing the tongue
    float n = fbm(vec2(xc * 1.3 + vSheet.x * 9.0, y * 2.6 - t * 2.2));
    xc += (n - 0.5) * 0.4 * y;
    float reach = 0.85 * sqrt(max(0.0, 1.0 - pow(y, 1.0))) * (0.62 + 0.4 * n);
    float d = abs(xc) / max(reach, 0.02);
    float body = 1.0 - smoothstep(0.3, 1.0, d);
    float tear = smoothstep(0.0, 0.35, (1.0 - y) + (n - 0.5) * 0.9 + 0.1);
    float f = body * tear * smoothstep(0.0, 0.05, y);
    float h = clamp((1.0 - d) * (1.0 - 0.8 * y) * (0.7 + 0.6 * n) * 1.15, 0.0, 1.0);
    vec3 col = mix(vec3(0.7, 0.05, 0.01), vec3(1.7, 0.42, 0.04), smoothstep(0.03, 0.4, h));
    col = mix(col, vec3(2.0, 1.0, 0.18), smoothstep(0.4, 0.8, h));
    col = mix(col, vec3(2.1, 1.4, 0.5), smoothstep(0.9, 1.0, h));
    float a = f * 0.4 * vSheet.w * (1.0 - fogAmount());
    gl_FragColor = vec4(min(col * uHeat * (1.0 + uFlare * 0.4) * a, vec3(1.0)), a);
    ${FINISH}
  }
`

/** The flames: additive, no depth write, so they glow over each other and the kettle shows through them */
export const flameMaterial = () =>
  glowing({
    vertexShader: VERT,
    fragmentShader: FRAG,
    blend: 'screen',
    sides: THREE.DoubleSide,
    uniforms: { uFlare: fireUniforms.uFlare, uHeat: fireUniforms.uHeat, uWind: fireUniforms.uWind },
  })
