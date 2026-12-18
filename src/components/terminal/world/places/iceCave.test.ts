import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { sceneStore } from '../../sceneStore'
import { groundAt } from '../terrain'
import type { Scans } from '../scans'
import { APEX, BACK, CRYSTALS, CZ, FALL, FLOOR, HALF, MOUTH, POOL, SOLIDS, layoutColumns, vaultHeight } from './iceCaveLayout'
import { floorParts, mouthParts } from './iceCaveRock'
import { mergeKinds } from './stoneSurface'
import { vaultGeometry } from './iceCaveVault'
import { fallDepth, fallRelief, iceGeometry } from './iceCaveFall'
import { hallMaterial } from './iceCaveMaterials'
import { HALL_FRAG } from './iceCaveShaderHall'
import { GLACIER } from './iceCaveShaderIce'
import { advance } from './iceCaveState'
import { PARTIALS, ringChord, ringNote } from './iceCaveSound'

const audio = vi.hoisted(() => {
  const made = { oscillators: [] as { freq: number }[] }
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() })
  const node = () => ({ connect: vi.fn(), gain: param(), delayTime: param(), frequency: param(), buffer: null as unknown })
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    createGain: node,
    createConvolver: node,
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createOscillator: () => {
      const o = { ...node(), type: 'sine', start: vi.fn(), stop: vi.fn(), frequency: { value: 0 } }
      made.oscillators.push(o.frequency)
      return o
    },
  }
  return { made, ctx }
})
vi.mock('../../../../utils/audio', () => ({ liveContext: () => audio.ctx }))

describe('the wall of basalt', () => {
  const columns = layoutColumns()
  it('has 150 to 250 pipes, none taller than about nine metres above the ground', () => {
    expect(columns.length).toBeGreaterThanOrEqual(150)
    expect(columns.length).toBeLessThanOrEqual(250)
    columns.forEach((c) => {
      expect(c.h).toBeGreaterThan(0)
      if (c.base < FLOOR + 3) expect(c.base + c.h - groundAt(c.x, c.z)).toBeLessThan(9.6)
    })
  })
  it('leaves the arch open: no pipe stands in the hall', () => {
    columns.filter((c) => c.base < FLOOR + 3 && c.x < BACK).forEach((c) => expect(Math.abs(c.z - CZ), `${c.x},${c.z}`).toBeGreaterThan(HALF + 0.3))
  })
})

describe('the hall', () => {
  it('is a squarish arch that narrows to nothing at the sides', () => {
    expect(vaultHeight(0)).toBeCloseTo(3.7, 5)
    expect(vaultHeight(HALF)).toBeCloseTo(0, 5)
    expect(vaultHeight(1)).toBeGreaterThan(3)
  })
  it('has normals pointing in: down from the roof, up from the floor', () => {
    const g = vaultGeometry()
    const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv]
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > FLOOR + 3.4) expect(n.getY(i)).toBeLessThan(0)
      // The floor strip is numbered from 90 along its second coordinate
      if (uv.getY(i) >= 90) expect(n.getY(i)).toBeGreaterThan(0.9)
    }
  })
  it('keeps the walkable floor at the ground', () => {
    const g = vaultGeometry()
    const floorY = new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).min.y
    expect(floorY - groundAt(77, CZ)).toBeLessThan(0.05)
    expect(floorY).toBeGreaterThanOrEqual(groundAt(77, CZ))
  })
  it('has fused ice in a single skin with no stretched triangles', () => {
    const g = iceGeometry()
    const [p, idx] = [g.attributes.position, g.index as THREE.BufferAttribute]
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < idx.count; i += 3) {
      a.fromBufferAttribute(p, idx.getX(i))
      b.fromBufferAttribute(p, idx.getX(i + 1))
      expect(a.distanceTo(b)).toBeLessThan(1.2)
    }
  })
})

describe('the frozen fall', () => {
  it('is columns of every width with gaps between them, not a row of ropes', () => {
    const across = Array.from({ length: 200 }, (_, i) => fallRelief((i / 199 - 0.5) * 2 * (FALL.half - 0.3), FLOOR + 2.5, 0.45))
    across.forEach((r) => {
      expect(r).toBeGreaterThanOrEqual(0)
      expect(r).toBeLessThanOrEqual(1)
    })
    // Runs of ice standing proud, each one column or several fused: their widths differ by more than double
    const runs = across.map((r) => (r > 0.3 ? 'i' : ' ')).join('').split(/ +/).filter(Boolean).map((run) => run.length)
    expect(runs.length).toBeGreaterThanOrEqual(3)
    expect(Math.max(...runs)).toBeGreaterThan(2 * Math.min(...runs))
    expect(across.filter((r) => r < 0.3).length).toBeGreaterThan(8)
  })
  it('swells at its foot and never leaves the rock', () => {
    const mean = (t: number) => {
      let sum = 0
      for (let i = 0; i < 60; i++) sum += fallDepth((i / 59 - 0.5) * 4, FLOOR + 5.4 * t, t)
      return sum / 60
    }
    expect(mean(0.08)).toBeGreaterThan(mean(0.8) * 1.5)
    for (let i = 0; i < 400; i++) {
      const d = fallDepth((((i * 37) % 100) / 100 - 0.5) * 6, FLOOR + (i % 20) * 0.27, (i % 20) / 20)
      expect(d).toBeGreaterThanOrEqual(0)
      expect(d).toBeLessThan(1.7)
    }
  })
  it('hangs only a few clear icicles on its face', () => {
    const g = iceGeometry()
    const { position, aKind } = g.attributes
    let corners = 0
    for (let i = 0; i < position.count; i++) if (aKind.getX(i) > 1.5 && position.getX(i) < MOUTH - 0.3) corners++
    // Nineteen corners to an icicle
    expect(corners / 19).toBeGreaterThan(8)
    expect(corners / 19).toBeLessThan(60)
  })
})

describe('the ice of the hall', () => {
  const count = (text: string, word: string) => text.split(word).length - 1
  it('is banded by height and cupped, with no light playing over it like water', () => {
    expect(GLACIER).not.toContain('caustic(')
    expect(GLACIER).toContain('float bed(vec3 p, float w)')
    expect(count(HALL_FRAG.slice(HALL_FRAG.indexOf('void main()')), 'caustic(')).toBe(0)
  })
  it('asks for little noise: one slow one from the hall, one for its frost', () => {
    expect(count(GLACIER, 'vnoise(') + count(GLACIER, 'fbm(')).toBeLessThanOrEqual(1)
    const main = HALL_FRAG.slice(HALL_FRAG.indexOf('void main()'))
    expect(count(main, 'vnoise(') + 3 * count(main, 'fbm(')).toBeLessThanOrEqual(3)
  })
  it('has a cheaper way for a weak device', () => {
    const scans = { rock: new THREE.Texture(), snow: new THREE.Texture() } as unknown as Scans
    expect(hallMaterial(scans, true).defines).toHaveProperty('CAVE_LOW')
    expect(hallMaterial(scans).defines ?? {}).not.toHaveProperty('CAVE_LOW')
    expect(GLACIER).toContain('#ifndef CAVE_LOW')
  })
})

describe('the small things', () => {
  /** Stand-ins for the scanned rocks */
  const shapes = [new THREE.IcosahedronGeometry(1, 1), new THREE.BoxGeometry(2, 1.4, 1.6)]
  const parts = [...mouthParts(shapes), ...floorParts(shapes)]
  const stones = parts.filter((p) => p.shape.userData.kind === 'rock')
  it('frame the mouth with broken rock that leaves the way through open', () => {
    const frame = stones.filter((p) => p.at![0] < MOUTH)
    expect(frame.length).toBeGreaterThan(12)
    frame.forEach(({ at }) => {
      const [y, z] = [at![1] - FLOOR, Math.abs(at![2] - CZ)]
      // Outside the arch: further from its middle than the opening is wide or high
      expect((z / HALF) ** 2.6 + (Math.max(y, 0) / APEX) ** 2.6).toBeGreaterThan(1)
    })
  })
  it('keep what lies on the floor inside apart from what is seen from far off', () => {
    floorParts(shapes).forEach(({ at }) => expect(at![0]).toBeGreaterThan(MOUTH))
    expect(mouthParts(shapes).filter((p) => p.shape.userData.kind === 'rock').every(({ at }) => at![0] < MOUTH)).toBe(true)
  })
  it('are a geometry that says which of it is scanned stone, inside the budget', () => {
    const g = mergeKinds(parts)
    expect(g.attributes.position.count / 3).toBeLessThan(14000)
    const look = g.attributes.aLook
    let scanned = 0
    for (let i = 0; i < look.count; i++) if (look.getZ(i) > 19.5) scanned++
    expect(scanned).toBeGreaterThan(look.count * 0.5)
  })
  it('hang icicles from the lip of the mouth, none low enough to walk into', () => {
    const g = iceGeometry()
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) > MOUTH + 0.1 || p.getX(i) < MOUTH - 0.25 || Math.abs(p.getZ(i) - CZ) > HALF - 0.3) continue
      expect(p.getY(i) - FLOOR).toBeGreaterThan(1.9)
    }
  })
})

describe('the way in', () => {
  /** Is a walker's centre at (x, z) pushed out of any solid? */
  const blocked = (x: number, z: number) =>
    SOLIDS.some((s) => ('r' in s ? Math.hypot(x - s.x, z - s.z) < s.r + 0.35 : Math.abs(x - s.x) < s.w / 2 + 0.35 && Math.abs(z - s.z) < s.d / 2 + 0.35))
  it('leads through the arch, beside the pool, to the crystals', () => {
    for (let x = MOUTH - 3; x < 78.4; x += 0.25) expect(blocked(x, CZ + 1.35), `x ${x}`).toBe(false)
    expect(blocked(POOL.x, POOL.z)).toBe(true)
  })
  it('is shut everywhere else along the wall', () => {
    for (let z = CZ - 14; z <= CZ + 14; z += 0.5) {
      if (Math.abs(z - CZ) < HALF) continue
      expect(blocked(MOUTH + 1.5, z) || blocked(MOUTH + 4, z), `z ${z}`).toBe(true)
    }
  })
})

describe('the crystals', () => {
  it('sing D minor pentatonic, rising', () => {
    const pitchClasses = CRYSTALS.map((c) => Math.round(69 + 12 * Math.log2(c.freq / 440)) % 12)
    pitchClasses.forEach((pc) => expect([0, 2, 5, 7, 9]).toContain(pc))
    CRYSTALS.slice(1).forEach((c, i) => expect(c.freq).toBeGreaterThan(CRYSTALS[i].freq))
    expect(CRYSTALS).toHaveLength(7)
  })
  it('make all of them sing only when played in rising order', () => {
    let state = { progress: 0, done: false }
    for (let i = 0; i < 7; i++) {
      expect(state.done).toBe(false)
      state = advance(state.progress, i)
    }
    expect(state.done).toBe(true)
    // A wrong note starts over, and a first note counts as a start
    state = advance(advance(advance(0, 0).progress, 1).progress, 3)
    expect(state.progress).toBe(0)
    expect(advance(3, 0).progress).toBe(1)
    expect(advance(2, 2).progress).toBe(3)
  })
  it('ring long glassy notes with partials through a reverb, only with the sound on', () => {
    sceneStore.setState({ sound: false })
    ringNote(2)
    expect(audio.made.oscillators).toHaveLength(0)
    sceneStore.setState({ sound: true })
    ringNote(2)
    expect(audio.made.oscillators.length).toBe(PARTIALS.length + 1)
    expect(audio.made.oscillators[0].value).toBeCloseTo(CRYSTALS[2].freq * 2 ** (-1.8 / 1200), 3)
    audio.made.oscillators.length = 0
    ringChord()
    expect(audio.made.oscillators.length).toBeGreaterThan(7 * PARTIALS.length)
  })
})
