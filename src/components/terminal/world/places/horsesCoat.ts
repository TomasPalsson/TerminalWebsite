import { FACE_AXIS, HEAD, POLL, onHead, type V3 } from './horsesSdf'

const v3 = (v: V3) => `vec3(${v.map((n) => n.toFixed(4)).join(',')})`

/** Bisection for the surface of the head, going out from inside along `at(k)` */
function surface(at: (k: number) => V3, lo: number, hi: number): number {
  let [inside, outside] = [lo, hi]
  for (let i = 0; i < 24; i++) {
    const mid = (inside + outside) / 2
    const [x, y, z] = at(mid)
    if (HEAD(x, y, z) < 0) inside = mid
    else outside = mid
  }
  return inside
}

/** Where the eye and the nostril sit on the skin of the head (right side; the shader mirrors them) */
export const EYE: V3 = (() => {
  const [, y, z] = onHead(0.165, 0.025)
  return [surface((k) => [k, y, z], 0, 0.2), y, z]
})()
export const NOSTRIL: V3 = (() => {
  const a = surface((k) => onHead(k, 0.002, 0.028), 0.3, 0.7)
  return onHead(a, 0.002, 0.028)
})()

export const NOISE = /* glsl */ `
  float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(mix(mix(hash31(i), hash31(i + e.yxx), f.x), mix(hash31(i + e.xyx), hash31(i + e.yyx), f.x), f.y),
               mix(mix(hash31(i + e.xxy), hash31(i + e.yxy), f.x), mix(hash31(i + e.xyy), hash31(i + e.yyy), f.x), f.y), f.z);
  }
  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
`

/** Colour of the hide at a rest position: dun, black, or a chestnut pinto; also what is eye, nostril and hoof */
export const COAT = /* glsl */ `
  const vec3 EYE_AT = ${v3(EYE)};
  const vec3 NOSTRIL_AT = ${v3(NOSTRIL)};
  const vec3 POLL_AT = ${v3(POLL)};
  const vec3 FACE_DIR = ${v3(FACE_AXIS)};

  struct Hide { vec3 color; float eye; float gloss; };

  Hide coat(int h, vec3 q, vec4 rig, float wobble, vec2 marks) {
    float along = dot(q - POLL_AT, FACE_DIR);
    bool head = rig.y > 0.5 && rig.z < 0.0 && along > -0.05;
    float lowLeg = (1.0 - smoothstep(0.3, 0.5, q.y)) * step(0.0, rig.z);
    float belly = smoothstep(0.88, 0.68, q.y) * step(rig.z, -0.5 + 0.0) ;
    vec3 c;
    if (h == 0) {
      // Dun: sandy tan, a dark stripe down the back, dark points and barred legs
      c = lin(vec3(0.66, 0.52, 0.33));
      c = mix(c, lin(vec3(0.74, 0.62, 0.45)), smoothstep(0.9, 0.7, q.y) * 0.8);
      float stripe = (1.0 - smoothstep(0.012, 0.03, abs(q.x))) * smoothstep(1.1, 1.22, q.y) * smoothstep(-0.85, -0.6, q.z);
      c = mix(c, lin(vec3(0.17, 0.12, 0.08)), stripe * 0.9);
      float bars = 0.6 + 0.4 * sin(q.y * 62.0 + wobble * 1.4);
      c = mix(c, lin(vec3(0.15, 0.11, 0.08)), lowLeg * (0.55 + 0.4 * bars));
      if (head) c = mix(c, lin(vec3(0.24, 0.17, 0.11)), smoothstep(0.1, 0.34, along) * 0.8);
    } else if (h == 1) {
      // Black, bleached a little brown where the sun has been
      c = lin(vec3(0.1, 0.095, 0.105));
      c = mix(c, lin(vec3(0.17, 0.12, 0.09)), smoothstep(0.1, 0.9, marks.y) * smoothstep(0.9, 1.3, q.y) * 0.8);
      if (head) c = mix(c, lin(vec3(0.2, 0.15, 0.12)), smoothstep(0.34, 0.5, along) * 0.6);
    } else {
      // Chestnut pinto: big white patches, white socks, a blaze, white belly
      c = lin(vec3(0.5, 0.26, 0.12));
      float n = marks.x + belly * 0.35;
      float white = smoothstep(0.7, 0.75, n);
      float sock = lowLeg * step(rig.z, 0.5) + lowLeg * step(2.5, rig.z);
      white = max(white, clamp(sock, 0.0, 1.0));
      if (head) white = max(white, (1.0 - smoothstep(0.02, 0.05, abs(q.x))) * smoothstep(0.0, 0.1, along));
      c = mix(c, lin(vec3(0.84, 0.81, 0.76)), white);
    }
    // Hooves: dark horn
    float hoof = (1.0 - smoothstep(0.06, 0.09, q.y)) * step(0.5, rig.w);
    c = mix(c, lin(vec3(0.07, 0.065, 0.065)), hoof);
    // Eyes: dark and wet, with a lighter brow around them
    float de = length(q - EYE_AT * vec3(sign(q.x), 1.0, 1.0));
    float eye = head ? 1.0 - smoothstep(0.011, 0.016, de) : 0.0;
    c = mix(c, c * 0.62, head ? (1.0 - smoothstep(0.016, 0.03, de)) * 0.8 : 0.0);
    c = mix(c, lin(vec3(0.015, 0.011, 0.01)), eye);
    vec3 nq = (q - NOSTRIL_AT * vec3(sign(q.x), 1.0, 1.0));
    float dn = length(vec3(nq.x * 1.8, dot(nq.yz, vec2(0.76, 0.65)) * 1.0, dot(nq.yz, vec2(-0.65, 0.76)) * 0.55));
    c = mix(c, lin(vec3(0.02, 0.012, 0.012)), head ? 1.0 - smoothstep(0.011, 0.019, dn) : 0.0);
    return Hide(c, eye, hoof * 0.5);
  }
`
