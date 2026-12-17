import { NOISE } from './horsesCoat'
import { POSE_GLSL } from './horsesGlsl'

/** Where the tail turns from */
const DOCK = 'vec3(0.0, 1.2, -0.79)'

/** Strands bend in the wind from their roots; the neck, legs and body then move them like the skin */
export const HAIR_VERTEX = {
  head: /* glsl */ `
    attribute vec3 aRoot;
    attribute vec4 aStrand;
    attribute vec4 aRig;
    varying float vS;
    varying float vSide;
    varying float vKind;
    varying float vRand;
    varying float vHorseH;
    varying float vLeg;
    ${NOISE}
    ${POSE_GLSL}
  `,
  normal: /* glsl */ `
    int hh = int(aRig.w + 0.5);
    float kind = aStrand.z;
    vS = aStrand.x;
    vSide = aStrand.w;
    vKind = kind;
    vRand = aStrand.y;
    vHorseH = aRig.w;
    vLeg = aRig.z;
    vec3 hairAt = position;
    vec3 hairOut = normalize(normal);
    vec3 along = hairAt - aRoot;
    float reach = length(along);
    float wave = aStrand.y * 6.2831;
    vec3 sway = vec3(sin(uTime * 1.7 + wave + vS * 3.0), 0.35 * sin(uTime * 2.3 + wave * 1.7 + vS * 2.0), cos(uTime * 1.3 + wave * 0.7 + vS * 3.0)) * (kind > 0.5 && kind < 1.5 ? 0.09 : 0.05);
    vec3 blown = (uAir[hh].xyz * (0.6 + 0.4 * uAir[hh].w) * 0.16 + sway) * vS * vS * (kind > 2.5 ? 0.3 : 1.0);
    if (reach > 1e-4) hairAt = aRoot + normalize(along + blown * reach * 2.2 / max(0.35, reach)) * reach;
    if (kind > 0.5 && kind < 1.5) {
      vec3 dock = ${DOCK};
      hairAt = dock + rz(rx(hairAt - dock, uTail[hh].y), uTail[hh].x);
    }
    if (kind > 2.5) legPose(hh, int(aRig.z + 0.5), 1.0, hairAt, hairOut);
    if (aRig.x > 0.0 || aRig.y > 0.5) neckPose(uNeck[hh], aRig.x, aRig.y, hairAt, hairOut);
    bodyPose(hh, hairAt, hairOut);
    vec3 objectNormal = hairOut;
  `,
}

const HAIR_COLORS = /* glsl */ `
  vec3 hairColor(int h, float kind, float s, float leg, float r) {
    vec3 root, tip;
    if (h == 0) { root = vec3(0.07, 0.055, 0.04); tip = vec3(0.22, 0.17, 0.11); }
    else if (h == 1) { root = vec3(0.025, 0.025, 0.03); tip = vec3(0.1, 0.09, 0.1); }
    else { root = vec3(0.42, 0.3, 0.17); tip = vec3(0.88, 0.8, 0.62); }
    if (kind > 2.5) {
      if (h == 0) { root = vec3(0.14, 0.1, 0.07); tip = vec3(0.3, 0.24, 0.17); }
      if (h == 2) { bool white = leg < 0.5 || leg > 2.5; root = white ? vec3(0.62, 0.6, 0.57) : vec3(0.4, 0.2, 0.09); tip = white ? vec3(0.9, 0.88, 0.85) : vec3(0.52, 0.28, 0.13); }
    }
    vec3 c = mix(root, tip, smoothstep(0.0, 1.0, s) * (0.5 + 0.5 * r));
    return pow(mix(c, vec3(0.7, 0.78, 0.9) * 0.4, 0.12 * s * r), vec3(2.2));
  }
`

/** Each ribbon is cut into a few thin locks that end at their own lengths, so tips fray */
export const HAIR_FRAGMENT = {
  head: /* glsl */ `
    varying float vS;
    varying float vSide;
    varying float vKind;
    varying float vRand;
    varying float vHorseH;
    varying float vLeg;
    ${NOISE}
    ${HAIR_COLORS}
  `,
  body: /* glsl */ `
    int hh = int(vHorseH + 0.5);
    float across = vSide * 0.5 + 0.5;
    float lock = floor(across * 11.0);
    float within = fract(across * 11.0) - 0.5;
    float lockEnd = 0.55 + 0.45 * hash31(vec3(lock, vRand * 91.0, vHorseH + vKind * 3.0));
    // Locks end at their own lengths in a point, and now and then one is missing
    if (vS > lockEnd || abs(within) > 0.5 * (1.0 - 0.85 * vS / lockEnd) + 0.08 || (hash31(vec3(lock, vRand * 33.0, 9.0)) < 0.18 && vS > 0.25)) discard;
    diffuseColor.rgb = hairColor(hh, vKind, vS, vLeg, hash31(vec3(lock, vRand * 17.0, 3.0))) * (0.82 + 0.36 * (0.5 - abs(within)) * 2.0);
  `,
}
