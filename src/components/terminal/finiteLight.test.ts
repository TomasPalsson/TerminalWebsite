import { describe, expect, it } from 'vitest'
import { keepLightFinite } from './finiteLight'

describe('keepLightFinite', () => {
  it('ends the chunk every lit material writes its colour with by a test for numbers that are none', () => {
    const chunks = { opaque_fragment: 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );' }
    keepLightFinite(chunks)
    expect(chunks.opaque_fragment).toMatch(/^gl_FragColor = vec4\(/)
    expect(chunks.opaque_fragment).toContain('isnan(')
    expect(chunks.opaque_fragment).toContain('isinf(')
  })

  it('adds it once however often it is asked for', () => {
    const chunks = { opaque_fragment: 'x' }
    keepLightFinite(chunks)
    const once = chunks.opaque_fragment
    keepLightFinite(chunks)
    expect(chunks.opaque_fragment).toBe(once)
  })
})
