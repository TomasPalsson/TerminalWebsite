import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { sceneStore } from './sceneStore'
import { useContextRecovery } from './useContextRecovery'

const setup = () => {
  const { result } = renderHook(() => useContextRecovery())
  const canvas = document.createElement('canvas')
  document.body.appendChild(canvas)
  result.current.handleCreated({ gl: { domElement: canvas } })
  const lose = () => act(() => void canvas.dispatchEvent(new Event('webglcontextlost')))
  return { result, canvas, lose }
}

describe('useContextRecovery', () => {
  beforeEach(() => sceneStore.setState({ quality: 'high' }))

  it('remounts at low quality after the first loss', () => {
    const { result, lose } = setup()
    lose()
    expect(result.current).toMatchObject({ lost: false, generation: 1 })
    expect(sceneStore.getState().quality).toBe('low')
  })

  it('gives up once nothing lighter is left, until the visitor retries', () => {
    const { result, lose } = setup()
    lose()
    lose()
    expect(sceneStore.getState().quality).toBe('minimal')
    lose()
    expect(result.current.lost).toBe(true)
    act(() => result.current.retry())
    expect(result.current).toMatchObject({ lost: false, generation: 3 })
  })

  it('ignores the context an unmounted canvas gives up by itself', () => {
    const { result, canvas, lose } = setup()
    canvas.remove()
    lose()
    expect(result.current).toMatchObject({ lost: false, generation: 0 })
    expect(sceneStore.getState().quality).toBe('high')
  })
})
