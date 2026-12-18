import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeParts, type Part } from '../room/geometry'
import { SHADOWS_TO } from './creatures/sight'
import { THINS_OVER, TOO_SMALL, bySize, shadowNear, shadowReach, thinningShadow } from './shade'

describe('who throws the moon\'s shadow', () => {
  it('is whatever the walker is within the shadow square\'s reach of, counting how far the thing and its shadow go', () => {
    expect(shadowNear({ x: 0, z: 0 }, SHADOWS_TO - 1, 0, 0)).toBe(true)
    expect(shadowNear({ x: 0, z: 0 }, SHADOWS_TO + 1, 0, 0)).toBe(false)
    expect(shadowNear({ x: 0, z: 0 }, 0, SHADOWS_TO + 9, 10)).toBe(true)
    expect(shadowNear({ x: 10, z: -60 }, -29, 25, 8)).toBe(false)
  })

  it('is a low thing only from nearer by: a cairn from twenty metres, a house from as far as there are shadows', () => {
    expect(shadowNear({ x: 0, z: 0 }, 17, 0, 0, 0.8)).toBe(true)
    expect(shadowNear({ x: 0, z: 0 }, 21, 0, 0, 0.8)).toBe(false)
    expect(shadowNear({ x: 0, z: 0 }, 27, 0, 0, 1.8)).toBe(false)
    expect(shadowNear({ x: 0, z: 0 }, SHADOWS_TO - 1, 0, 0, 6)).toBe(true)
    expect(shadowNear({ x: 0, z: 0 }, SHADOWS_TO + 1, 0, 0, 60)).toBe(false)
  })
})

describe('a low thing\'s shadow on the way out', () => {
  it('thins from whole to nothing over the last metres before it is let go, measured from the walker', () => {
    const { depth, eye } = thinningShadow(2, 0.95)
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: 'void main() {\n#include <project_vertex>\n}', fragmentShader: 'void main() {\n#include <clipping_planes_fragment>\n}' }
    depth.onBeforeCompile(shader as never, null as never)
    const span = shader.uniforms.uShadeSpan.value as THREE.Vector2
    expect(span.y).toBeCloseTo(shadowReach(2, 0.95), 6)
    expect(span.y - span.x).toBe(THINS_OVER)
    // Where it is let go is where `shadowNear` stops asking for it
    expect(shadowNear({ x: 0, z: 0 }, span.y - 0.01, 0, 2, 0.95)).toBe(true)
    expect(shadowNear({ x: 0, z: 0 }, span.y + 0.01, 0, 2, 0.95)).toBe(false)
    expect(shader.uniforms.uShadeEye.value).toBe(eye)
    expect(shader.vertexShader).toContain('vShadeAt = ')
    expect(shader.fragmentShader).toContain('discard')
    expect(shader.fragmentShader.indexOf('discard')).toBeLessThan(shader.fragmentShader.indexOf('#include <clipping_planes_fragment>'))
    expect(depth.depthPacking).toBe(THREE.RGBADepthPacking)
  })
})

describe('what is too small to throw a shadow', () => {
  const parts: Part[] = [
    { shape: new THREE.BoxGeometry(2, 1, 1), at: [0, 0.5, 0] },
    { shape: new THREE.BoxGeometry(0.05, 0.08, 0.05), at: [3, 0, 0] },
    { shape: new THREE.BoxGeometry(1, 3, 1), at: [6, 1.5, 0] },
    { shape: new THREE.SphereGeometry(TOO_SMALL * 0.2, 6, 4), at: [9, 0, 0] },
  ]
  const merged = mergeParts(parts)
  const { casting, small } = bySize(merged, parts)
  const xs = (g: THREE.BufferGeometry) => {
    const at = new Set<number>()
    for (let i = g.drawRange.start; i < g.drawRange.start + g.drawRange.count; i++) at.add(Math.round(g.attributes.position.getX((g.index as THREE.BufferAttribute).getX(i)) / 3))
    return [...at].sort()
  }

  it('is drawn apart from what is big enough, and the two together are every corner once', () => {
    expect(xs(casting)).toEqual([0, 2])
    expect(xs(small as THREE.BufferGeometry)).toEqual([1, 3])
    expect(casting.drawRange.count + (small?.drawRange.count ?? 0)).toBe(merged.attributes.position.count)
    expect(new Set((casting.index as THREE.BufferAttribute).array).size).toBe(merged.attributes.position.count)
  })

  it('shares the corners with what it was split from, so nothing is kept twice', () => {
    expect(casting.attributes.position).toBe(merged.attributes.position)
    expect(small?.attributes.normal).toBe(merged.attributes.normal)
    expect(small?.index).toBe(casting.index)
  })

  it('leaves everything throwing its shadow when the parts do not add up to the geometry, or nothing is small', () => {
    expect(bySize(merged, parts.slice(1))).toEqual({ casting: merged, small: null })
    expect(bySize(mergeParts(parts.slice(0, 1)), parts.slice(0, 1)).small).toBeNull()
  })
})
