import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { thinned } from '../creatures/thrift'
import { PLACES, SEA_LEVEL, groundAt } from '../terrain'
import { cliffGeometry } from './puffinsCliff'
import { Colony, PEEK_OUT, SPEED, type Puffin } from './puffinsColony'
import { LOOP, LOOP_LENGTH, PIECES, along, chart, flightAt, type Spot } from './puffinsFlight'
import { seat } from './puffinsFlock'
import { BLUFF, BURROW, COLUMN, INNER, SOLIDS, STACK, STAND, cellAt, columns, cragAt, ledges, roofAt, roster, topOf } from './puffinsLayout'
import { rounded } from './puffinsLook'
import { GROWL, REACH } from './puffinsSound'
import { ANCHOR, RODE } from './fishingBoatSwell'

const run = (colony: Colony, seconds: number, shown?: number, each?: (t: number) => void) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    colony.step(1 / 30, shown)
    each?.(t)
  }
}
const until = (colony: Colony, ok: () => boolean, most = 60) => {
  for (let t = 0; t < most && !ok(); t += 1 / 30) colony.step(1 / 30)
  return ok()
}
/** A colony where nobody goes anywhere of its own accord for a while */
const quiet = () => {
  const colony = new Colony(11)
  ;(colony as unknown as { next: number }).next = 1e6
  return colony
}

describe('the puffins\' cliff', () => {
  it('stands on the shore, well away from the pier, the seals and everybody else', () => {
    expect(groundAt(BLUFF.x, BLUFF.z + 4)).toBeGreaterThan(SEA_LEVEL)
    expect(groundAt(BLUFF.x, BLUFF.z - 3)).toBeLessThan(SEA_LEVEL)
    expect(groundAt(STACK.x, STACK.z)).toBeLessThan(SEA_LEVEL - 0.3)
    for (const place of Object.values(PLACES)) expect(Math.hypot(place.x - BLUFF.x, place.z - BLUFF.z)).toBeGreaterThan(place.r + 12)
    expect(Math.hypot(ANCHOR.x - STACK.x, ANCHOR.z - STACK.z)).toBeGreaterThan(RODE + 20)
  })

  it('is a honeycomb: every column the same distance from its six neighbours', () => {
    const here = cellAt({ i: 1, j: 2 })
    for (const [i, j] of [[1, 1], [1, 3], [0, 2], [0, 3], [2, 2], [2, 3]]) {
      const there = cellAt({ i, j })
      expect(Math.hypot(there.x - here.x, there.z - here.z)).toBeCloseTo(2 * INNER, 5)
    }
    expect(2 * INNER).toBeLessThan(2 * COLUMN)
  })

  it('has a bluff and a stack with open water between them', () => {
    const all = columns()
    const onStack = all.filter((c) => Math.hypot(c.x - STACK.x, c.z - STACK.z) < 4)
    expect(all.length).toBeGreaterThan(100)
    expect(all.length).toBeLessThan(200)
    expect(onStack.length).toBeGreaterThan(15)
    expect(Math.max(...onStack.map((c) => c.top))).toBeGreaterThan(5)
    expect(cragAt((BLUFF.x + STACK.x) / 2, (BLUFF.z + STACK.z) / 2)).toBeLessThan(0)
    expect(topOf({ i: 40, j: 40 })).toBeNull()
  })

  it('steps down to the beach, so that the low ledges are within reach of it', () => {
    const near = ledges().filter((l) => !l.far)
    expect(near.length).toBe(5)
    for (const l of near) {
      const beach = groundAt(l.x, l.z + 2)
      expect(beach).toBeGreaterThan(SEA_LEVEL)
      expect(Math.hypot(2, l.y - (beach + 1.6))).toBeLessThan(3)
      expect(l.z).toBeGreaterThan(BLUFF.z)
    }
  })

  it('gives every ledge a wall behind it for the burrow and keeps the ledges apart', () => {
    const all = ledges()
    expect(all.filter((l) => l.far).length).toBe(2)
    all.forEach((l, n) => {
      expect(roofAt(l.x, l.z - 2 * INNER)).toBeGreaterThan(l.y)
      for (const other of all.slice(0, n)) expect(Math.hypot(other.x - l.x, other.z - l.z)).toBeGreaterThan(1)
    })
    expect(STAND - BURROW.face).toBeGreaterThan(0.2)
    expect(STAND).toBeLessThan(INNER - 0.1)
  })

  it('is solid where it is too high to step on to, and leaves the beach before it free', () => {
    const inside = (x: number, z: number) => SOLIDS.some((s) => Math.abs(x - s.x) < s.w / 2 && Math.abs(z - s.z) < s.d / 2)
    for (const c of columns()) if (c.top > 1 && groundAt(c.x, c.z) > SEA_LEVEL - 0.25) expect(inside(c.x, c.z), `${c.x},${c.z}`).toBe(true)
    expect(inside(BLUFF.x, BLUFF.z + 4.2)).toBe(false)
    expect(inside(BLUFF.x - 4.5, BLUFF.z + 2.5)).toBe(false)
  })

  it('is one geometry well within a place\'s triangles, snow on the tops and wet at the foot', () => {
    const lump = new THREE.IcosahedronGeometry(1, 1)
    const g = cliffGeometry([lump])
    const { position, aCoat } = g.attributes
    expect(position.count / 3).toBeLessThan(30000)
    let [snowy, wet, snowInSpray] = [0, 0, 0]
    for (let i = 0; i < position.count; i++) {
      if (aCoat.getY(i) > 0.9) snowy++
      if (aCoat.getZ(i) > 0.9) wet++
      if (aCoat.getY(i) > 0.3 && position.getY(i) < SEA_LEVEL + 0.1) snowInSpray++
    }
    expect(snowy).toBeGreaterThan(500)
    expect(wet).toBeGreaterThan(500)
    expect(snowInSpray).toBe(0)
    expect(g.boundingSphere?.radius).toBeLessThan(16)
  })
})

describe('the colony', () => {
  it('is nine birds: two pairs, three by themselves on the bluff and two out on the stack', () => {
    const all = roster()
    expect(all.length).toBe(9)
    expect(all.filter((p) => p.ledge.far).length).toBe(2)
    all.forEach((p, i) => {
      if (p.mate < 0) return expect(p.side).toBe(0)
      expect(all[p.mate].mate).toBe(i)
      expect(all[p.mate].ledge).toBe(p.ledge)
      expect(all[p.mate].side).toBe(-p.side)
    })
  })

  it('never shows half a pair, however far it is thinned', () => {
    const all = roster()
    for (const quality of ['high', 'medium', 'low', 'minimal'] as const) {
      const shown = thinned(all.length, quality)
      all.slice(0, shown).forEach((p) => expect(p.mate).toBeLessThan(shown))
      expect(all.slice(0, shown).some((p) => p.ledge.far)).toBe(true)
    }
    expect(thinned(all.length, 'minimal')).toBe(5)
  })

  it('stands on its ledges to begin with, nobody in anybody else\'s way', () => {
    const { birds } = new Colony()
    birds.forEach((b, i) => {
      expect(b.y).toBe(b.ledge.y)
      expect(b.z).toBeCloseTo(b.ledge.z + STAND)
      for (const other of birds.slice(0, i)) expect(Math.hypot(other.x - b.x, other.z - b.z)).toBeGreaterThan(0.2)
    })
  })

  it('left alone looks about, shuffles, stretches and bills, and stays on its ledge doing it', () => {
    const colony = quiet()
    const seen = new Set<string>()
    let turned = 0
    run(colony, 90, undefined, () =>
      colony.birds.forEach((b) => {
        seen.add(b.act)
        turned = Math.max(turned, Math.abs(b.turn))
        expect(Math.hypot(b.x - b.ledge.x, b.z - b.ledge.z)).toBeLessThan(INNER)
        expect(b.y).toBe(b.ledge.y)
      })
    )
    expect([...seen].sort()).toEqual(['bill', 'shuffle', 'stand', 'stretch'])
    expect(turned).toBeGreaterThan(0.6)
  })

  it('bills two at a time, face to face', () => {
    const colony = quiet()
    expect(until(colony, () => colony.birds[0].act === 'bill' && colony.birds[0].t > 1.2)).toBe(true)
    const [a, b] = colony.birds
    expect(b.act).toBe('bill')
    expect(a.yaw).toBeCloseTo(Math.PI / 2, 1)
    expect(b.yaw).toBeCloseTo(-Math.PI / 2, 1)
    expect(a.nod).toBeGreaterThan(0.1)
  })

  it('opens its wings to stretch and shuts them again', () => {
    const colony = quiet()
    const lone = colony.birds[2]
    expect(until(colony, () => lone.act === 'stretch' && lone.spread > 0.95)).toBe(true)
    expect(until(colony, () => lone.act === 'stand' && lone.spread < 0.02)).toBe(true)
  })

  it('sends one off for a round now and then, never two at once unless they are frightened', () => {
    const colony = new Colony(5)
    let [flights, most] = [0, 0]
    run(colony, 120, undefined, () => {
      most = Math.max(most, colony.birds.filter((b) => b.act === 'fly').length)
      flights += colony.events.splice(0).filter((e) => e.kind === 'whirr').length
    })
    expect(flights).toBeGreaterThan(3)
    expect(flights).toBeLessThan(13)
    expect(most).toBe(1)
  })

  it('moves only the birds a weak device shows', () => {
    const colony = new Colony(5)
    const before = colony.birds.slice(5).map((b) => ({ ...b }))
    run(colony, 60, 5)
    expect(colony.birds.slice(5)).toEqual(before)
    expect(colony.nearest(BLUFF.x, BLUFF.z + 4, 5)).toBeLessThan(5)
  })
})

describe('a round over the water', () => {
  const from = { x: BLUFF.x, y: SEA_LEVEL + 1.7, z: BLUFF.z + 1.6 + STAND }
  const flown = (spot: Spot, way: number) => {
    const heights = chart(spot, way, new Float32Array(PIECES + 1))
    return (s: number) => flightAt(spot, s, way, heights, { x: 0, y: 0, z: 0 })
  }

  it('begins and ends on the ledge', () => {
    for (const way of [1, -1]) {
      for (const s of [0, 1]) {
        const at = flown(from, way)(s)
        expect(at.x).toBeCloseTo(from.x, 5)
        expect(at.y).toBeCloseTo(from.y, 5)
        expect(at.z).toBeCloseTo(from.z, 5)
      }
    }
  })

  it('goes out over the sea and low over it, to one side and back from the other', () => {
    const half = flown(from, 1)(0.5)
    expect(half.z).toBeCloseTo(from.z - LOOP.out, 5)
    expect(groundAt(half.x, half.z)).toBeLessThan(SEA_LEVEL)
    expect(half.y).toBeCloseTo(SEA_LEVEL + LOOP.skim, 2)
    expect(flown(from, 1)(0.2).x).toBeLessThan(from.x - 8)
    expect(flown(from, 1)(0.8).x).toBeGreaterThan(from.x + 8)
    expect(flown(from, -1)(0.2).x).toBeGreaterThan(from.x + 8)
  })

  it('swings out from the face before it turns along it', () => {
    expect(flown(from, 1)(0.05).z).toBeGreaterThan(from.z + 0.5)
    expect(flown(from, 1)(0.95).z).toBeGreaterThan(from.z + 0.5)
  })

  it('never goes through the rock or the water, from any ledge', () => {
    for (const l of ledges()) {
      const spot = { x: l.x, y: l.y, z: l.z + STAND }
      for (const way of [1, -1]) {
        const at = flown(spot, way)
        for (let s = 0.03; s <= 0.97; s += 0.004) expect(at(s).y, `${l.x},${l.z} ${way} ${s}`).toBeGreaterThan(roofAt(at(s).x, at(s).z) + 0.2)
      }
    }
  })

  it('is slower off the ledge and on to it than in the middle, with no jump anywhere', () => {
    expect(along(0)).toBe(0)
    expect(along(1)).toBeCloseTo(1)
    expect(along(0.05) - along(0)).toBeLessThan(along(0.55) - along(0.5))
    for (const l of ledges()) {
      const at = flown({ x: l.x, y: l.y, z: l.z + STAND }, 1)
      let last = at(0)
      for (let s = 0.002; s <= 1; s += 0.002) {
        const now = at(s)
        expect(Math.hypot(now.x - last.x, now.y - last.y, now.z - last.z)).toBeLessThan(0.4)
        last = now
      }
    }
    expect(LOOP_LENGTH).toBeGreaterThan(70)
    expect(LOOP_LENGTH / SPEED).toBeLessThan(10)
  })

  it('a bird that is sent goes round with its wings beating and comes down where it stood, feet first', () => {
    const colony = quiet()
    const bird = colony.birds[2]
    bird.go = 0
    colony.step(1 / 30)
    expect(bird.act).toBe('fly')
    expect(colony.events.map((e) => e.kind)).toContain('whirr')
    let [furthest, level, feet] = [0, 0, 0]
    const beat = bird.beat
    for (let t = 0; t < 12 && bird.act === 'fly'; t += 1 / 30) {
      colony.step(1 / 30)
      furthest = Math.max(furthest, Math.hypot(bird.x - bird.ledge.x, bird.z - bird.ledge.z))
      level = Math.max(level, bird.level)
      if (bird.act === 'fly') feet = bird.feet
    }
    expect(bird.act).toBe('stand')
    expect(furthest).toBeGreaterThan(LOOP.out - 1)
    expect(level).toBe(1)
    expect(feet).toBeGreaterThan(0.8)
    expect(bird.beat - beat).toBeGreaterThan(200)
    expect(colony.events.map((e) => e.kind)).toContain('land')
    run(colony, 1.5)
    expect(bird.spread).toBeLessThan(0.05)
    expect(bird.level).toBeLessThan(0.01)
    expect(Math.hypot(bird.x - bird.ledge.x - bird.drift, bird.z - bird.ledge.z - STAND)).toBeLessThan(0.02)
  })

  it('a fright sends everybody off the rock, one after another', () => {
    const colony = quiet()
    colony.scare()
    const left: number[] = []
    run(colony, 4, undefined, (t) => colony.events.splice(0).forEach((e) => e.kind === 'whirr' && left.push(t)))
    expect(left.length).toBeGreaterThan(6)
    expect(left[left.length - 1] - left[0]).toBeGreaterThan(1)
    expect(until(colony, () => colony.birds.every((b) => b.act !== 'fly'), 20)).toBe(true)
  })
})

describe('a puffin that is reached for', () => {
  const hidden = (b: Puffin) => b.z < b.ledge.z + BURROW.face - 0.15

  it('is the nearest one on the bluff, never one out on the stack', () => {
    const colony = quiet()
    const i = colony.nearest(STACK.x, STACK.z)
    expect(i).toBeGreaterThanOrEqual(0)
    expect(colony.birds[i].ledge.far).toBe(false)
    const lone = colony.birds[2]
    expect(colony.nearest(lone.x, lone.z + 0.3)).toBe(2)
  })

  it('waddles in at the mouth of its burrow, looks out of it, growls, and comes back out to where it stood', () => {
    const colony = quiet()
    const bird = colony.birds[2]
    colony.shoo(2)
    expect(bird.act).toBe('enter')
    let rocked = 0
    expect(until(colony, () => ((rocked = Math.max(rocked, Math.abs(bird.rock))), bird.act === 'inside'), 6)).toBe(true)
    expect(rocked).toBeGreaterThan(0.1)
    expect(hidden(bird)).toBe(true)
    expect(Math.abs(bird.x - bird.ledge.x)).toBeLessThan(0.02)
    expect(until(colony, () => bird.act === 'peek' && bird.t > 2, 6)).toBe(true)
    expect(colony.events.map((e) => e.kind)).toContain('growl')
    // Its head is out of the mouth and the rest of it is not
    expect(bird.yaw).toBe(0)
    expect(bird.z).toBeCloseTo(bird.ledge.z + BURROW.face + PEEK_OUT, 2)
    expect(PEEK_OUT).toBeLessThan(0.05)
    expect(until(colony, () => bird.act === 'stand', 20)).toBe(true)
    run(colony, 1)
    expect(bird.z).toBeCloseTo(bird.ledge.z + STAND, 1)
  })

  it('goes in by the middle of the ledge even when it shares it, and its mate stays out', () => {
    const colony = quiet()
    const [bird, mate] = colony.birds
    colony.shoo(0)
    let widest = 0
    expect(
      until(colony, () => {
        if (bird.z < bird.ledge.z + BURROW.face + 0.02) widest = Math.max(widest, Math.abs(bird.x - bird.ledge.x))
        return bird.act === 'peek'
      }, 10)
    ).toBe(true)
    expect(widest).toBeLessThan(BURROW.wide / 2)
    expect(['stand', 'shuffle', 'stretch']).toContain(mate.act)
  })

  it('is not to be had while it flies or hides, and is not frightened out of its burrow', () => {
    const colony = quiet()
    const bird = colony.birds[2]
    colony.shoo(2)
    until(colony, () => bird.act === 'peek', 10)
    colony.shoo(2)
    expect(bird.act).toBe('peek')
    colony.scare()
    run(colony, 1)
    expect(bird.act).toBe('peek')
    expect(colony.nearest(bird.x, bird.z)).not.toBe(2)
  })
})

describe('how a puffin is put in its place', () => {
  const bird = (): Puffin => ({ ...new Colony().birds[2], yaw: 0, x: 0, y: 0, z: 0 })
  const at = (m: THREE.Matrix4, p: [number, number, number]) => new THREE.Vector3(...p).applyMatrix4(m)

  it('stands on its feet where the colony has it', () => {
    const feet = at(seat(bird()).body.clone(), [0, 0, 0])
    expect(feet.x).toBeCloseTo(0)
    expect(feet.y).toBeCloseTo(0, 1)
    expect(at(seat(bird()).body.clone(), [0, 0.2, 0]).y).toBeCloseTo(0.2, 1)
  })

  it('lies level on the wing, head first', () => {
    const m = seat({ ...bird(), level: 1 }).body.clone()
    const [head, feet] = [at(m, [0, 0.2, 0]), at(m, [0, 0, 0])]
    expect(head.z - feet.z).toBeGreaterThan(0.15)
    expect(Math.abs(head.y - feet.y)).toBeLessThan(0.13)
  })

  it('is given the way its surface faces, the same on both sides of a seam', () => {
    // A ball cut into flat faces that share no corners: every corner must come out facing away from the middle
    const g = rounded(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('normal'))
    const { position, normal } = g.attributes
    for (let i = 0; i < position.count; i++) {
      const [p, n] = [new THREE.Vector3().fromBufferAttribute(position, i), new THREE.Vector3().fromBufferAttribute(normal, i)]
      expect(n.length()).toBeCloseTo(1, 5)
      expect(n.dot(p.normalize())).toBeGreaterThan(0.999)
    }
  })

  it('rolls into its turn', () => {
    const m = seat({ ...bird(), level: 1, bank: 0.4 }).wings.clone()
    // Its right wing, which is at -x when it faces +z, goes down
    expect(at(m, [-0.2, 0, 0]).y).toBeLessThan(at(m, [0.2, 0, 0]).y)
  })
})

describe('what a puffin sounds like', () => {
  it('growls low and falling, and is not heard far', () => {
    for (const [length, from, to] of GROWL) {
      expect(length).toBeLessThan(1)
      expect(from).toBeGreaterThan(to)
      expect(from).toBeLessThan(160)
    }
    expect(REACH.growl).toBeLessThan(REACH.whirr)
    expect(REACH.whirr).toBeLessThan(40)
  })
})
