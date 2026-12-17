import { EAR_BASE } from './horsesShape'
import { JOINTS, NECK_BASE, POLL, type V3 } from './horsesSdf'

const v3 = (v: V3) => `vec3(${v.map((n) => n.toFixed(4)).join(',')})`

/** The number of horses the shaders know of */
export const HORSES = 3

/** Per-horse state, written every frame from the CPU. See `horsesUniforms` for what each slot holds. */
export const POSE_UNIFORMS = /* glsl */ `
  uniform vec4 uPlace[${HORSES}];
  uniform vec4 uTilt[${HORSES}];
  uniform vec4 uNeck[${HORSES}];
  uniform vec4 uEars[${HORSES}];
  uniform vec4 uTail[${HORSES}];
  uniform vec4 uAir[${HORSES}];
  uniform vec4 uLeg[${HORSES * 4}];
  uniform float uTime;
`

/** Turns about each axis, the same signs as horsesPose.ts */
const TURNS = /* glsl */ `
  vec3 rx(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
  vec3 ry(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
  vec3 rz(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z); }
  float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
`

const LEGS = /* glsl */ `
  const vec3 HIP[2] = vec3[2](${v3(JOINTS[0][0])}, ${v3(JOINTS[1][0])});
  const vec3 KNEE[2] = vec3[2](${v3(JOINTS[0][1])}, ${v3(JOINTS[1][1])});
  const vec3 FET[2] = vec3[2](${v3(JOINTS[0][2])}, ${v3(JOINTS[1][2])});
  /** Hip, then knee, then fetlock: each turns what is below it, the smoother the nearer the joint */
  void legPose(int h, int leg, float w, inout vec3 p, inout vec3 n) {
    vec4 a = uLeg[h * 4 + leg];
    int kind = leg >= 2 ? 1 : 0;
    float side = (leg - (leg / 2) * 2) == 0 ? 1.0 : -1.0;
    vec3 hip = HIP[kind] * vec3(side, 1.0, 1.0), knee = KNEE[kind] * vec3(side, 1.0, 1.0), fet = FET[kind] * vec3(side, 1.0, 1.0);
    float belowKnee = 1.0 - smoothstep(knee.y - 0.08, knee.y + 0.08, p.y);
    float belowFet = 1.0 - smoothstep(fet.y - 0.03, fet.y + 0.05, p.y);
    p = fet + rx(p - fet, a.z * belowFet * w);
    p = knee + rx(p - knee, a.y * belowKnee * w);
    p = hip + rx(p - hip, a.x * w);
    n = rx(n, a.x * w);
  }
`

const HEAD_AND_EARS = /* glsl */ `
  const vec3 NECK_BASE = ${v3(NECK_BASE)};
  const vec3 POLL = ${v3(POLL)};
  const vec3 EAR_BASE = ${v3(EAR_BASE)};
  void neckPose(vec4 k, float t, float head, inout vec3 p, inout vec3 n) {
    if (head > 0.5) { p = POLL + rx(p - POLL, k.y); n = rx(n, k.y); }
    p = NECK_BASE + ry(rx(p - NECK_BASE, k.x * t), k.z * t);
    n = ry(rx(n, k.x * t), k.z * t);
  }
  void earPose(int h, float side, inout vec3 p) {
    vec3 base = EAR_BASE * vec3(side, 1.0, 1.0);
    float pitch = side < 0.0 ? uEars[h].x : uEars[h].y;
    float turn = side < 0.0 ? uEars[h].z : uEars[h].w;
    p = base + ry(rx(p - base, pitch), turn);
  }
`

const BODY = /* glsl */ `
  /** On the ground, leaning with the slope and the turn, facing its way, in the world */
  void bodyPose(int h, inout vec3 p, inout vec3 n) {
    vec4 place = uPlace[h], tilt = uTilt[h];
    p *= uTail[h].z;
    p = rz(rx(p, tilt.x), tilt.y);
    n = rz(rx(n, tilt.x), tilt.y);
    p.y += tilt.z;
    p = ry(p, place.w) + place.xyz;
    n = ry(n, place.w);
  }
`

/** Everything the horse's skin needs to move, as functions to call from a vertex shader */
export const POSE_GLSL = `${POSE_UNIFORMS}${TURNS}${LEGS}${HEAD_AND_EARS}${BODY}`

/** The whole rig for a point of skin: breath and shivers, ears, legs, neck, then the world */
export const SKIN_POSE = /* glsl */ `
  void poseSkin(int h, vec4 rig, vec4 tone, inout vec3 p, inout vec3 n) {
    float breath = sin(uTime * 1.6 + 0.5 * sin(uTime * 1.6)) * uNeck[h].w;
    float ribs = smoothstep(0.3, 0.0, abs(p.z - 0.05)) * smoothstep(0.7, 0.95, p.y) * (1.0 - smoothstep(1.2, 1.3, p.y));
    float shiver = uTilt[h].w * smoothstep(0.7, 0.3, abs(p.z - 0.25)) * sin(p.z * 41.0 + p.y * 17.0 + uTime * 58.0);
    p += n * (breath * 0.005 * ribs + shiver * 0.0035);
    if (tone.x != 0.0) earPose(h, tone.x, p);
    if (rig.z >= 0.0 && rig.w > 0.0) legPose(h, int(rig.z + 0.5), rig.w, p, n);
    if (rig.x > 0.0 || rig.y > 0.5) neckPose(uNeck[h], rig.x, rig.y, p, n);
    bodyPose(h, p, n);
  }
`
