import * as THREE from 'three'

/** Seconds, written once a frame by Swarm and read by every creature's vertex shader */
export const swarmClock = { value: 0 }

/**
 * Per-instance data, one float each: a white hit flash, 1 for elites, and a stable phase so no two creatures move
 * in step. Added to a geometry here so every shape gets the same three.
 */
export function addInstanceData(geometry: THREE.BufferGeometry, cap: number) {
  for (const name of ['aFlash', 'aElite', 'aPhase']) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1)
    attr.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute(name, attr)
  }
  return geometry
}

/** How each kind moves, as GLSL run on `transformed` (object space) after the vertex is placed */
export const MOTION = {
  none: '',
  // Legs hang below the body; they swing out of step, left against right
  bug: /* glsl */ `
    float leg = smoothstep(-0.22, -0.34, transformed.y);
    float swing = sin(uTime * 24.0 + aPhase + sign(transformed.x) * 1.7 + transformed.z * 14.0);
    transformed.z += swing * 0.1 * leg;
    transformed.y += abs(swing) * 0.05 * leg;
    transformed.y += sin(uTime * 24.0 + aPhase) * 0.012;
  `,
  virus: /* glsl */ `
    float spin = uTime * 2.2 + aPhase;
    float cs = cos(spin), sn = sin(spin);
    transformed.xz = mat2(cs, -sn, sn, cs) * transformed.xz;
    transformed *= 1.0 + 0.09 * sin(uTime * 6.0 + aPhase);
  `,
  leak: /* glsl */ `
    transformed *= vec3(1.0 + 0.1 * sin(uTime * 5.0 + transformed.y * 5.0 + aPhase), 1.0 + 0.14 * sin(uTime * 4.2 + aPhase), 1.0 + 0.1 * cos(uTime * 5.5 + transformed.x * 5.0 + aPhase));
  `,
  // A heavy bob, harder up top than in the feet
  daemon: /* glsl */ `
    float stomp = abs(sin(uTime * 3.0 + aPhase));
    transformed.y += (stomp - 0.5) * 0.2 * smoothstep(-1.2, 0.3, transformed.y);
    transformed.x += sin(uTime * 3.0 + aPhase) * 0.05 * smoothstep(-0.5, 1.2, transformed.y);
  `,
  // Every body segment ripples a little behind the head, so a line of them reads as one snake
  worm: /* glsl */ `
    transformed.x += sin(uTime * 9.0 + aPhase + transformed.z * 3.0) * 0.06;
    transformed.y += abs(sin(uTime * 9.0 + aPhase)) * 0.05;
  `,
  // A hovering drone: bob, and a slow wobble about its aim
  spammer: /* glsl */ `
    transformed.y += sin(uTime * 3.0 + aPhase) * 0.08;
    transformed.x += sin(uTime * 1.7 + aPhase) * 0.04 * transformed.y;
  `,
  // A corrupted frame: horizontal slices of the skull tear sideways now and then, and the jaw chews
  boss: /* glsl */ `
    float band = floor(transformed.y * 2.5);
    float tick = floor(uTime * 9.0);
    float tear = step(0.86, hash21(vec2(band, tick)));
    transformed.x += (hash21(vec2(band + 7.0, tick)) - 0.5) * 0.9 * tear;
    float jaw = smoothstep(-1.2, -1.9, transformed.y) * smoothstep(-0.8, 0.4, transformed.z);
    transformed.y -= jaw * (0.15 + 0.15 * sin(uTime * 7.0));
    transformed.x += sin(uTime * 40.0) * 0.015;
  `,
} as const

export type MotionName = keyof typeof MOTION

type Look = { motion: MotionName; opacity?: number; roughness?: number; smooth?: boolean }

/**
 * A lit, vertex-coloured material with the flash, gold elite look and glowing accents wired in. One instance of
 * this per kind keeps each kind a single draw call.
 */
/** A hit squashes the body flat and wide for the 0.12 s the flash lasts, then it springs back */
const SQUASH = 'transformed *= vec3(1.0 + 0.22 * aFlash, 1.0 - 0.16 * aFlash, 1.0 + 0.22 * aFlash);'

export function creatureMaterial({ motion, opacity = 1, roughness = 0.55, smooth = false }: Look) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0.25, flatShading: !smooth })
  if (opacity < 1) Object.assign(material, { transparent: true, opacity, depthWrite: false })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = swarmClock
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aFlash; attribute float aElite; attribute float aPhase;
        uniform float uTime; varying float vFlash; varying float vElite;
        float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vFlash = aFlash; vElite = aElite;\n ${MOTION[motion]}\n ${SQUASH}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n varying float vFlash; varying float vElite;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float glow = smoothstep(0.88, 0.96, max(vColor.r, max(vColor.g, vColor.b)));
        // clamp: a face looking straight at the camera can round to dot > 1, and pow of a negative is NaN, which the
        // bloom pass then smears across the whole screen as black
        float rim = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.7, 0.1), vElite * 0.4);
        totalEmissiveRadiance += vColor * glow * 1.7 + vec3(0.3) * vFlash + vec3(1.0, 0.75, 0.15) * vElite * (0.12 + rim * 1.4);`,
      )
  }
  return material
}
