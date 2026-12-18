import * as THREE from 'three'

export type Vec3 = [number, number, number]

/**
 * The fox in its rest pose stands on the origin facing +z, x to its left, y up, as the model is baked (see
 * scripts/creatures.mjs). Everything that moves is moved by the vertex shader from two attributes and a handful of
 * uniforms, so one skin serves the fur, the shadow and the eyes. The joints below were read off the model.
 */
type Limb = { hip: Vec3; knee: Vec3; ankle: Vec3; paw: Vec3; radius: number }

const mirror = ([x, y, z]: Vec3): Vec3 => [-x, y, z]
const FRONT: Limb = { hip: [0.052, 0.2, 0.178], knee: [0.052, 0.128, 0.182], ankle: [0.052, 0.05, 0.186], paw: [0.052, 0.012, 0.205], radius: 0.03 }
const HIND: Limb = { hip: [0.062, 0.215, -0.095], knee: [0.066, 0.135, -0.045], ankle: [0.066, 0.085, -0.085], paw: [0.066, 0.012, -0.06], radius: 0.04 }
const flip = (l: Limb): Limb => ({ ...l, hip: mirror(l.hip), knee: mirror(l.knee), ankle: mirror(l.ankle), paw: mirror(l.paw) })

/** Front left, front right, hind left, hind right */
export const LEGS: Limb[] = [FRONT, flip(FRONT), HIND, flip(HIND)]

export const NECK: Vec3 = [0, 0.27, 0.17]
export const SPINE: Vec3 = [0, 0.2, -0.1]
/** The model carries its brush in a curl; foxDress lays it out straight along `dir` so the shader can swing it */
export const TAIL = { root: [0, 0.218, -0.14] as Vec3, dir: new THREE.Vector3(0, -0.25, -1).normalize(), length: 0.37 }
export const EAR_BASE = (side: number): Vec3 => [side * 0.045, 0.36, 0.25]
export const EYE_Y = 0.313

/** One 4-vector per kind of motion, set every frame (see foxPose.ts for what the numbers mean) */
export type FoxUniforms = {
  uHip: { value: THREE.Vector4 }
  uKnee: { value: THREE.Vector4 }
  uAnkle: { value: THREE.Vector4 }
  /** lift, pitch, bend, how far the rump tucks in (sitting) */
  uBody: { value: THREE.Vector4 }
  /** yaw, pitch, roll, eyes open */
  uHead: { value: THREE.Vector4 }
  /** left yaw, left pitch, right yaw, right pitch */
  uEars: { value: THREE.Vector4 }
  /** raise, sweep, ripple, wrap */
  uTail: { value: THREE.Vector4 }
  uCurl: { value: number }
  /** How hard the coat streams back: 0 still … 1 flat out */
  uFlow: { value: number }
  uShells: { value: number }
}

export const foxUniforms = (shells: number): FoxUniforms => ({
  uHip: { value: new THREE.Vector4() },
  uKnee: { value: new THREE.Vector4() },
  uAnkle: { value: new THREE.Vector4() },
  uBody: { value: new THREE.Vector4() },
  uHead: { value: new THREE.Vector4(0, 0, 0, 1) },
  uEars: { value: new THREE.Vector4() },
  uTail: { value: new THREE.Vector4() },
  uCurl: { value: 0 },
  uFlow: { value: 0 },
  uShells: { value: shells },
})

const v3 = (v: readonly number[]) => `vec3(${v.map((n) => n.toFixed(4)).join(',')})`
const arr = (pick: (l: Limb) => Vec3) => `vec3[4](${LEGS.map((l) => v3(pick(l))).join(',')})`

/** Declarations shared by every material that wears the rig */
export const RIG_HEAD = /* glsl */ `
  attribute vec4 aRig;
  attribute vec4 aBody;
  uniform vec4 uHip, uKnee, uAnkle, uBody, uHead, uEars, uTail;
  uniform float uCurl, uTime;
  const vec3 HIP[4] = ${arr((l) => l.hip)};
  const vec3 KNEE[4] = ${arr((l) => l.knee)};
  const vec3 ANKLE[4] = ${arr((l) => l.ankle)};
  const vec3 NECK = ${v3(NECK)};
  const vec3 SPINE = ${v3(SPINE)};
  const vec3 EAR = ${v3(EAR_BASE(1))};
  const vec3 TAIL_ROOT = ${v3(TAIL.root)};
  const vec3 TAIL_DIR = ${v3(TAIL.dir.toArray())};
  const float TAIL_LEN = ${TAIL.length.toFixed(3)};
  vec3 gP;
  vec3 gN;
  void turnX(vec3 pivot, float a) {
    float c = cos(a), s = sin(a);
    vec3 q = gP - pivot;
    gP = pivot + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c);
    gN = vec3(gN.x, gN.y * c - gN.z * s, gN.y * s + gN.z * c);
  }
  void turnY(vec3 pivot, float a) {
    float c = cos(a), s = sin(a);
    vec3 q = gP - pivot;
    gP = pivot + vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
    gN = vec3(gN.x * c + gN.z * s, gN.y, -gN.x * s + gN.z * c);
  }
  void turnZ(vec3 pivot, float a) {
    float c = cos(a), s = sin(a);
    vec3 q = gP - pivot;
    gP = pivot + vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z);
    gN = vec3(gN.x * c - gN.y * s, gN.x * s + gN.y * c, gN.z);
  }
  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
  /** How far the tail is turned from its rest pose at k (0 root … 1 tip) */
  mat3 tailFrame(float k) {
    float wave = sin(uTime * 6.5 - k * 5.0) * uTail.z;
    float pitch = uTail.x * k + wave * k * 0.6;
    float yaw = uTail.y * k + sin(uTime * 4.7 - k * 3.6) * uTail.z * 0.8 * k + uTail.w * k * k;
    return rotY(yaw) * rotX(pitch);
  }
  void moveTail() {
    float s = clamp(dot(gP - TAIL_ROOT, TAIL_DIR), 0.0, TAIL_LEN);
    vec3 off = gP - TAIL_ROOT - TAIL_DIR * s;
    vec3 c = TAIL_ROOT;
    for (int i = 0; i < 6; i++) c += tailFrame((float(i) + 0.5) / 6.0 * s / TAIL_LEN) * TAIL_DIR * (s / 6.0);
    mat3 q = tailFrame(s / TAIL_LEN);
    gP = c + q * off;
    gN = q * gN;
  }
  void bend(float k) {
    float a = k * gP.z;
    float h1 = abs(a) < 0.001 ? a * 0.5 : (1.0 - cos(a)) / a;
    float h2 = abs(a) < 0.001 ? 1.0 : sin(a) / a;
    float c = cos(a), s = sin(a);
    gP = vec3(gP.x * c + gP.z * h1, gP.y, -gP.x * s + gP.z * h2);
    gN = vec3(gN.x * c + gN.z * s, gN.y, -gN.x * s + gN.z * c);
  }
  /** Poses a point and its normal: limbs, ears and tail first, then head, then the spine carries all of it */
  void rig(vec3 rest, vec3 normal0) {
    gP = rest;
    gN = normal0;
    int leg = int(aRig.x + 0.5) - 1;
    if (leg >= 0) {
      turnX(ANKLE[leg], uAnkle[leg] * aRig.w);
      turnX(KNEE[leg], uKnee[leg] * aRig.z);
      turnX(HIP[leg], uHip[leg] * aRig.y);
    }
    if (aBody.z != 0.0) {
      bool left = aBody.z > 0.0;
      vec3 base = vec3(left ? EAR.x : -EAR.x, EAR.yz);
      turnX(base, (left ? uEars.y : uEars.w) * abs(aBody.z));
      turnY(base, (left ? uEars.x : uEars.z) * abs(aBody.z));
    }
    if (aBody.y > 0.0) moveTail();
    if (aBody.w > 3.0) gP.y = ${EYE_Y.toFixed(4)} + (gP.y - ${EYE_Y.toFixed(4)}) * max(uHead.w, 0.08);
    turnZ(NECK, uHead.z * aBody.x);
    turnX(NECK, uHead.y * aBody.x);
    turnY(NECK, uHead.x * aBody.x);
    float along = smoothstep(-0.13, 0.17, rest.z);
    turnX(SPINE, uBody.y * along);
    turnY(SPINE, uBody.z * along);
    // Sitting, the rump tucks in under the back, so the torso is not a ferret's
    if (uBody.w > 0.0 && (aRig.x < 0.5 || aRig.x > 2.5)) gP.z = mix(gP.z, 0.1 + (gP.z - 0.1) * 0.66, uBody.w * smoothstep(0.08, -0.05, gP.z));
    if (uCurl > 0.0001) bend(uCurl);
    gP.y += uBody.x;
  }
`
