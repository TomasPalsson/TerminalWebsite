import * as THREE from 'three'

/**
 * A pixel that is not a number (a normal that came out with no length, where two faces of a thin thing meet) is one
 * dark dot by itself, but bloom blurs it over half the screen as a white fog. So every lit material writes black
 * instead: one test a pixel, in the chunk all of three's own materials end with.
 */
const GUARD = /* glsl */ `
if ( isnan( gl_FragColor.r + gl_FragColor.g + gl_FragColor.b ) || isinf( gl_FragColor.r + gl_FragColor.g + gl_FragColor.b ) ) gl_FragColor.rgb = vec3( 0.0 );
`

/** Asked for before the first material is compiled; asking twice changes nothing */
export function keepLightFinite(chunks: Record<string, string> = THREE.ShaderChunk) {
  if (!chunks.opaque_fragment.includes(GUARD)) chunks.opaque_fragment += GUARD
}
