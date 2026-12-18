import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { PLACES, SEA_LEVEL, groundAt } from '../terrain'
import { Covey, FLUSH, SPREAD, WARY, along, rise } from './ptarmigansCovey'
import { DROP, Flock, TOES, seat } from './ptarmigansFlock'
import { FIRST, HOP, LAND, chooseSite, clearAir, openSnow, type Ground } from './ptarmigansGround'
import { HIP, MIDDLE, SHOULDER, WING, wingAngle, wingEdges, wingGeometry } from './ptarmigansLook'
import { PACE, Stride, trail } from './ptarmigansTracks'

const FAR = { x: 500, z: 500 }
/** A world that is all open snow, with a gentle slope so that heights mean something */
const PLAIN: Ground = { height: (x, z) => 2 + x * 0.02 - z * 0.01, open: () => true, clear: () => true }
const run = (covey: Covey, seconds: number, eye = FAR) => {
  for (let t = 0; t < seconds; t += 1 / 30) covey.step(1 / 30, eye)
}
const middle = (covey: Covey) => ({
  x: covey.birds.reduce((sum, b) => sum + b.x, 0) / covey.birds.length,
  z: covey.birds.reduce((sum, b) => sum + b.z, 0) / covey.birds.length,
})

describe('where ptarmigans can be', () => {
  it('starts them on open snow near, but not on, the way to the star hill', () => {
    expect(openSnow(FIRST.x, FIRST.z)).toBe(true)
    const [a, b] = [PLACES.cabin, PLACES.telescope]
    const t = ((FIRST.x - a.x) * (b.x - a.x) + (FIRST.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2)
    const off = Math.hypot(FIRST.x - (a.x + (b.x - a.x) * t), FIRST.z - (a.z + (b.z - a.z) * t))
    expect(t).toBeGreaterThan(0.3)
    expect(t).toBeLessThan(0.9)
    expect(off).toBeGreaterThan(4)
    expect(off).toBeLessThan(8)
  })

  it('keeps them off every place, the wood, the sea and the edge of the world', () => {
    for (const p of Object.values(PLACES)) expect(openSnow(p.x, p.z)).toBe(false)
    expect(openSnow(60, 51)).toBe(false)
    expect(openSnow(0, -70)).toBe(false)
    expect(openSnow(0, 120)).toBe(false)
    expect(clearAir(PLACES.cabin.x, PLACES.cabin.z)).toBe(false)
    expect(clearAir(FIRST.x, FIRST.z)).toBe(true)
  })

  it('sends a flushed covey 25 to 40 m to open snow, away from whoever came, again and again', () => {
    let at = FIRST
    let seed = 0
    const random = () => (Math.sin(++seed * 12.9898) * 43758.5453) % 1 * 0.5 + 0.5
    for (let i = 0; i < 12; i++) {
      const eye = { x: at.x + 3 * Math.sin(i * 1.3), z: at.z + 3 * Math.cos(i * 1.3) }
      const to = chooseSite(at, eye, random)
      const far = Math.hypot(to.x - at.x, to.z - at.z)
      expect(far).toBeGreaterThanOrEqual(HOP.near)
      expect(far).toBeLessThanOrEqual(HOP.far)
      expect(openSnow(to.x, to.z)).toBe(true)
      expect(groundAt(to.x, to.z)).toBeGreaterThan(SEA_LEVEL + 3)
      expect(Math.hypot(to.x - eye.x, to.z - eye.z)).toBeGreaterThan(20)
      at = to
    }
  })

  it('goes straight away when nothing is in the way, and nowhere when there is nowhere', () => {
    const to = chooseSite({ x: 0, z: 0 }, { x: 0, z: -3 }, () => 0.5, PLAIN)
    expect(to.x).toBeCloseTo(0, 5)
    expect(to.z).toBeGreaterThan(HOP.near)
    expect(chooseSite({ x: 1, z: 2 }, { x: 0, z: 0 }, () => 0.5, { ...PLAIN, open: () => false })).toEqual({ x: 1, z: 2 })
  })
})

describe('a covey left alone', () => {
  it('stands on the snow, close together but not on top of each other', () => {
    const covey = new Covey(5, 5)
    expect(covey.birds).toHaveLength(5)
    for (const b of covey.birds) {
      expect(b.y).toBeCloseTo(groundAt(b.x, b.z), 6)
      expect(Math.hypot(b.x - FIRST.x, b.z - FIRST.z)).toBeLessThan(SPREAD)
      for (const o of covey.birds) if (o !== b) expect(Math.hypot(o.x - b.x, o.z - b.z)).toBeGreaterThan(0.5)
    }
  })

  it('pecks, looks about and shuffles a little, and never leaves the ground or its patch', () => {
    const covey = new Covey(3, 5, PLAIN, { x: 0, z: 0 })
    const start = covey.birds.map((b) => ({ x: b.x, z: b.z }))
    let [pecked, looked] = [0, 0]
    for (let t = 0; t < 90; t += 1 / 30) {
      covey.step(1 / 30, FAR)
      for (const b of covey.birds) {
        pecked = Math.max(pecked, b.peck)
        looked = Math.max(looked, Math.abs(b.turn))
        expect(b.aloft).toBe(false)
        expect(b.spread).toBe(0)
        expect(b.y).toBeCloseTo(PLAIN.height(b.x, b.z), 6)
        expect(Math.hypot(b.x, b.z)).toBeLessThan(SPREAD + 0.1)
      }
    }
    expect(pecked).toBeGreaterThan(0.9)
    expect(looked).toBeGreaterThan(0.5)
    expect(covey.birds.some((b, i) => Math.hypot(b.x - start[i].x, b.z - start[i].z) > 0.4)).toBe(true)
    expect(covey.events).toHaveLength(0)
  })

  it('presses itself flat and keeps still while somebody is near but not too near', () => {
    const covey = new Covey(3, 5, PLAIN, { x: 0, z: 0 })
    const eye = { x: 0, z: (WARY + FLUSH) / 2 + SPREAD }
    run(covey, 3, eye)
    const was = covey.birds.map((b) => ({ x: b.x, z: b.z }))
    run(covey, 5, eye)
    covey.birds.forEach((b, i) => {
      expect(b.tuck).toBeGreaterThan(0.8)
      expect(b.peck).toBeLessThan(0.2)
      expect(b.x).toBe(was[i].x)
      expect(b.z).toBe(was[i].z)
    })
    expect(covey.flushed).toBe(false)
  })
})

describe('a covey put up', () => {
  const flush = (ground: Ground = PLAIN, site = { x: 0, z: 0 }) => {
    const covey = new Covey(5, 5, ground, site)
    const from = middle(covey)
    const eye = { x: covey.birds[0].x + FLUSH * 0.6, z: covey.birds[0].z }
    covey.step(1 / 30, eye)
    return { covey, from, eye }
  }

  it('goes up all together within half a second, with one whirr and one call', () => {
    const { covey, eye } = flush()
    expect(covey.flushed).toBe(true)
    run(covey, 0.7, eye)
    expect(covey.flying).toBe(5)
    run(covey, 0.6, eye)
    expect(covey.events.filter((e) => e.kind === 'whirr')).toHaveLength(1)
    expect(covey.events.filter((e) => e.kind === 'croak')).toHaveLength(1)
  })

  it('flies low and never through the snow, wings spread, and lands 25 to 40 m off', () => {
    const { covey, from, eye } = flush()
    let [top, seconds] = [0, 0]
    while (covey.flushed && seconds < 20) {
      covey.step(1 / 60, eye)
      seconds += 1 / 60
      for (const b of covey.birds) {
        const up = b.y - PLAIN.height(b.x, b.z)
        expect(up).toBeGreaterThan(-1e-6)
        top = Math.max(top, up)
        if (b.aloft && b.flight && b.flight.t > 0.3 && b.flight.dur - b.flight.t > 0.3) expect(b.spread).toBeGreaterThan(0.9)
      }
    }
    expect(seconds).toBeGreaterThan(2)
    expect(seconds).toBeLessThan(6)
    expect(top).toBeGreaterThan(1.5)
    expect(top).toBeLessThan(4)
    const to = middle(covey)
    const far = Math.hypot(to.x - from.x, to.z - from.z)
    expect(far).toBeGreaterThan(HOP.near - 2)
    expect(far).toBeLessThan(HOP.far + 2)
    expect(Math.hypot(to.x - eye.x, to.z - eye.z)).toBeGreaterThan(far - FLUSH)
    expect(covey.events.filter((e) => e.kind === 'land')).toHaveLength(5)
  })

  it('settles again where it came down: wings shut, feet on the snow, feeding', () => {
    const { covey, eye } = flush()
    run(covey, 12, eye)
    expect(covey.flushed).toBe(false)
    for (const b of covey.birds) {
      expect(b.spread).toBeLessThan(1e-3)
      expect(b.level).toBeLessThan(1e-3)
      expect(b.y).toBeCloseTo(PLAIN.height(b.x, b.z), 6)
      expect(Math.hypot(b.x - covey.site.x, b.z - covey.site.z)).toBeLessThan(SPREAD + 0.1)
    }
  })

  it('clears the real land all the way, wherever it is chased', () => {
    const covey = new Covey(5, 5)
    for (let chase = 0; chase < 6; chase++) {
      const eye = { x: covey.birds[chase % 5].x + 2, z: covey.birds[chase % 5].z + 1 }
      for (let t = 0; t < 9; t += 1 / 30) {
        covey.step(1 / 30, eye)
        for (const b of covey.birds) {
          expect(b.y - groundAt(b.x, b.z)).toBeGreaterThan(-1e-6)
          if (b.aloft) expect(clearAir(b.x, b.z)).toBe(true)
        }
      }
      expect(covey.flushed).toBe(false)
      expect(LAND.open(covey.site.x, covey.site.z)).toBe(true)
    }
  })

  it('goes up for a snowball too, but only once at a time', () => {
    const covey = new Covey(5, 5, PLAIN, { x: 0, z: 0 })
    covey.startle()
    const bound = { ...covey.site }
    covey.startle()
    expect(covey.site).toEqual(bound)
    run(covey, 1)
    expect(covey.flying).toBe(5)
  })
})

describe('the shape of a flight', () => {
  it('starts fast, ends still, and is highest early', () => {
    expect(along(0)).toBe(0)
    expect(along(1)).toBe(1)
    expect(along(0.02)).toBeLessThan(0.005)
    expect(along(0.25)).toBeGreaterThan(0.3)
    for (let u = 0; u < 1; u += 0.01) expect(along(u + 0.01)).toBeGreaterThanOrEqual(along(u))
    expect(along(1) - along(0.95)).toBeLessThan(0.02)
  })

  it('never lurches: no hundredth of a flight is flown at twice the speed of the whole', () => {
    for (let u = 0; u < 1; u += 0.01) expect(along(u + 0.01) - along(u)).toBeLessThan(0.02)
  })

  it('swings round to its way as it comes off the snow, and does not jump to it', () => {
    const covey = new Covey(3, 4, PLAIN, { x: 0, z: 0 })
    covey.startle()
    const was = covey.birds.map((b) => b.yaw)
    let most = 0
    for (let k = 0; k < 40; k++) {
      covey.step(0.02, FAR)
      covey.birds.forEach((b, i) => {
        most = Math.max(most, Math.abs(Math.atan2(Math.sin(b.yaw - was[i]), Math.cos(b.yaw - was[i]))))
        was[i] = b.yaw
      })
    }
    expect(covey.flying).toBe(4)
    expect(most).toBeLessThan(0.4)
  })

  it('goes up early and comes down slowly', () => {
    expect(rise(0)).toBeCloseTo(0, 6)
    expect(rise(1)).toBeCloseTo(0, 6)
    let best = 0
    for (let s = 0; s <= 1; s += 0.01) if (rise(s) > rise(best)) best = s
    expect(best).toBeGreaterThan(0.25)
    expect(best).toBeLessThan(0.45)
  })
})

describe('how a ptarmigan is put on the snow', () => {
  const bird = () => new Covey(1, 1, PLAIN, { x: 0, z: 0 }).birds[0]

  it('stands with its toes just in the snow, and lower by its legs when it crouches', () => {
    const b = bird()
    Object.assign(b, { tuck: 0, yaw: 0.7 })
    const at = new THREE.Vector3().setFromMatrixPosition(seat(b).body)
    expect(at.x).toBeCloseTo(b.x, 6)
    expect(at.y).toBeCloseTo(b.y - TOES, 6)
    b.tuck = 1
    expect(new THREE.Vector3().setFromMatrixPosition(seat(b).body).y).toBeCloseTo(b.y - TOES - DROP, 6)
    expect(DROP).toBeLessThan(HIP.y)
  })

  it('lies level about its own middle on the wing, with its wings at the same place', () => {
    const b = bird()
    Object.assign(b, { level: 1, tuck: 1, yaw: 0, pitch: 0, y: 10 })
    const { body, wings } = seat(b)
    const middleNow = MIDDLE.clone().applyMatrix4(body)
    expect(middleNow.y).toBeCloseTo(10 - TOES + MIDDLE.y, 6)
    expect(new THREE.Vector3().setFromMatrixPosition(wings).distanceTo(middleNow)).toBeLessThan(1e-6)
    // The crown, straight above the feet as it stands, is carried forward of the middle
    expect(new THREE.Vector3(0, 0.3, 0).applyMatrix4(body).z).toBeGreaterThan(b.z + 0.1)
  })
})

describe('wings', () => {
  it('are a pair, mirrored, hinged at the shoulders and a wing long', () => {
    const g = wingGeometry()
    const p = g.attributes.position as THREE.BufferAttribute
    const w = g.attributes.aWing as THREE.BufferAttribute
    g.computeBoundingBox()
    expect(g.boundingBox!.max.x).toBeCloseTo(SHOULDER.x + WING, 6)
    expect(g.boundingBox!.min.x).toBeCloseTo(-SHOULDER.x - WING, 6)
    for (let i = 0; i < p.count; i++) {
      expect(Math.sign(p.getX(i))).toBe(w.getX(i))
      expect(Math.abs(p.getX(i))).toBeCloseTo(SHOULDER.x + w.getY(i) * WING, 6)
    }
    expect(g.index!.count % 3).toBe(0)
  })

  it('are broad at the root and come to nothing at the tip', () => {
    const [front, back] = wingEdges(0)
    expect(front - back).toBeGreaterThan(0.12)
    const [tipFront, tipBack] = wingEdges(1)
    expect(tipFront - tipBack).toBeCloseTo(0, 6)
  })

  it('beat above and below level, the tip after the root, and bow down when held', () => {
    let [high, low] = [0, 0]
    for (let beat = 0; beat < 6.3; beat += 0.1) {
      high = Math.max(high, wingAngle(beat, 0, 0))
      low = Math.min(low, wingAngle(beat, 0, 0))
    }
    expect(high).toBeGreaterThan(0.9)
    expect(low).toBeLessThan(-0.7)
    expect(wingAngle(Math.PI / 2 + 0.9, 1, 0)).toBeCloseTo(wingAngle(Math.PI / 2, 0, 0), 6)
    expect(wingAngle(1, 0, 1)).toBeLessThan(0)
    expect(wingAngle(1, 1, 1)).toBeLessThan(wingAngle(1, 0, 1))
  })
})

describe('tracks', () => {
  it('wander about a patch a pace at a time without leaving it', () => {
    let seed = 0
    const random = () => (Math.sin(++seed * 78.233) * 43758.5453) % 1 * 0.5 + 0.5
    const prints = trail({ x: 10, z: -4 }, random, 120, 3)
    expect(prints).toHaveLength(120)
    prints.forEach((p, i) => {
      expect(Math.hypot(p.x - 10, p.z + 4)).toBeLessThan(3.6)
      if (i === 0) return
      const pace = Math.hypot(p.x - prints[i - 1].x, p.z - prints[i - 1].z)
      expect(pace).toBeGreaterThan(PACE * 0.6)
      expect(pace).toBeLessThan(PACE * 1.5)
    })
  })

  it('are left a pace apart by a bird that walks, left foot and right by turns, and none by one that stands', () => {
    const stride = new Stride(2)
    const first = stride.step(0, { x: 0, z: 0, yaw: 0 })!
    expect(stride.step(0, { x: 0, z: PACE * 0.5, yaw: 0 })).toBeNull()
    const second = stride.step(0, { x: 0, z: PACE * 1.1, yaw: 0 })!
    expect(Math.sign(first.x)).toBe(-Math.sign(second.x))
    expect(Math.abs(first.x)).toBeLessThan(0.03)
    expect(second.z).toBeCloseTo(PACE * 1.1, 6)
    expect(stride.step(0, { x: 0, z: PACE * 1.2, yaw: 0 })).toBeNull()
  })

  it('begin again where a bird comes down from a flight', () => {
    const stride = new Stride(1)
    stride.step(0, { x: 0, z: 0, yaw: 0 })
    stride.lift(0)
    expect(stride.step(0, { x: 0.001, z: 0, yaw: 0 })).not.toBeNull()
  })
})

describe('the covey as it is drawn', () => {
  const flock = () => new Flock(new THREE.BoxGeometry(0.2, 0.2, 0.3), null, 5)

  it('is culled by one ball that holds every bird drawn, wherever the covey has got to', () => {
    const covey = new Covey(5, 5)
    const drawn = flock()
    drawn.show(covey.birds)
    const ball = drawn.bodies.mesh.boundingSphere as THREE.Sphere
    expect(drawn.wings.mesh.boundingSphere).toBe(ball)
    expect(drawn.bodies.mesh.frustumCulled).toBe(true)
    for (const b of covey.birds) expect(ball.center.distanceTo(new THREE.Vector3(b.x, b.y, b.z))).toBeLessThan(ball.radius - 1)
    covey.startle()
    for (let i = 0; i < 240; i++) covey.step(1 / 60, new THREE.Vector3(0, 0, 0))
    drawn.show(covey.birds)
    for (const b of covey.birds) expect(ball.center.distanceTo(new THREE.Vector3(b.x, b.y, b.z))).toBeLessThan(ball.radius - 1)
  })

  it('draws only as many as a small device is given, and the ball is round those', () => {
    const covey = new Covey(5, 5)
    const drawn = flock()
    drawn.show(covey.birds, 3)
    expect([drawn.bodies.mesh.count, drawn.wings.mesh.count]).toEqual([3, 3])
    const ball = drawn.bodies.mesh.boundingSphere as THREE.Sphere
    covey.birds.slice(0, 3).forEach((b) => expect(ball.center.distanceTo(new THREE.Vector3(b.x, b.y, b.z))).toBeLessThan(ball.radius))
  })
})
