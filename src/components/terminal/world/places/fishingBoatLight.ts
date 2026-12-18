import * as THREE from 'three'
import { SEA_LEVEL } from '../terrain'
import { worldUniforms } from '../worldUniforms'

/**
 * The riding light as it is seen from the shore: a small halo round the glass, and its road on the water, which
 * always runs from under the light towards whoever looks. Two squares in one draw call, placed by the shader.
 */

const VERT = /* glsl */ `
  uniform vec3 uLight;
  attribute float aKind;
  varying vec2 vAt;
  varying float vKind;
  void main() {
    vAt = position.xy;
    vKind = aKind;
    vec3 eye = cameraPosition;
    vec3 at;
    if (aKind < 0.5) {
      // The halo: a square facing the eye, growing a little with distance so that it never shrinks to nothing
      float far = distance(eye, uLight);
      vec3 right = normalize(cross(uLight - eye, vec3(0.0, 1.0, 0.0)));
      vec3 up = normalize(cross(right, uLight - eye));
      at = uLight + (right * position.x + up * position.y) * (0.35 + far * 0.012);
    } else {
      // The road: flat on the water from under the light towards the eye, as long as the light is high and far
      vec3 foot = vec3(uLight.x, ${SEA_LEVEL.toFixed(3)} + 0.02, uLight.z);
      vec2 way = eye.xz - foot.xz;
      float far = max(length(way), 0.001);
      way /= far;
      float reach = min(far * 0.6, (uLight.y - foot.y) * 2.6);
      at = foot + vec3(way.x, 0.0, way.y) * (position.y * 0.5 + 0.42) * reach + vec3(-way.y, 0.0, way.x) * position.x * (0.35 + 0.02 * far);
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vAt;
  varying float vKind;
  void main() {
    float shine;
    if (vKind < 0.5) {
      float d = clamp(length(vAt), 0.0, 1.0);
      shine = pow(1.0 - d, 3.0) * 0.9;
    } else {
      // Broken into dashes by the swell, brightest under the light, thinning out towards the eye
      float along = vAt.y * 0.5 + 0.5;
      float across = 1.0 - smoothstep(0.0, 1.0, abs(vAt.x) * (1.6 - along));
      float dashes = 0.45 + 0.55 * sin(along * 46.0 - uTime * 1.7 + sin(vAt.x * 2.3 + along * 11.0 + uTime * 0.9) * 0.9);
      shine = across * across * dashes * smoothstep(0.0, 0.1, along) * pow(1.0 - along, 1.6) * 0.5;
    }
    gl_FragColor = vec4(uColor * shine, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The two squares: `aKind` 0 for the halo, 1 for the road on the water. `light` is where the glass is, in the world. */
export function beacon(light: THREE.Vector3, color = '#ffe2b0'): THREE.Mesh {
  const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...corners, ...corners], 3))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1))
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uLight: { value: light }, uTime: worldUniforms.uTime, uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const mesh = new THREE.Mesh(g, material)
  // Placed by the shader, so its own bounds say nothing: it is small, and culled with the boat instead
  mesh.frustumCulled = false
  mesh.raycast = () => null
  mesh.renderOrder = 3
  return mesh
}
