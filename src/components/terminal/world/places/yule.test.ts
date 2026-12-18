import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { Solid } from '../colliders'
import { thrift } from '../creatures/thrift'
import { PLACES, SEA_LEVEL, WORLD_RADIUS, groundAt } from '../terrain'
import { BENCH } from './cabinProps'
import { X_OUT, Z_MID, Z_NORTH, Z_SOUTH } from './cabinDims'
import { solidsAround } from './campfireSet'
import { SOLIDS as CHURCH } from './churchLayout'
import { fence } from './farmFence'
import { FX, FZ, HOUSE } from './farmLayout'
import { props } from './farmProps'
import { LADS } from './yuleCalendar'
import { KEEP_AWAY, PERCHES, SHOWING, perchFor, showing } from './yuleCatWatch'
import { BONES, ladPieces, skinned, standUp } from './yuleFigure'
import { ALL_PLANS, PLANS, floorOf, onCabinRoof, type LadPlan, type Pt } from './yuleLads'
import { FLEE, LadMind, SAFE, SHY, TrailMind, hideAt } from './yuleMind'
import { CHANNELS, SLAM, apply, atEase, doorAjar, poseFor, settle, type Stance } from './yulePose'
import { PACE, trail } from './yulePrints'
import { heldBy, standingBy } from './yuleProps'
import { yuleTier } from './yuleTier'

/** Everything the walker cannot walk through near where a lad goes */
const SOLIDS: Solid[] = [
  { x: 0, z: Z_MID, w: 2 * X_OUT + 0.1, d: Z_SOUTH - Z_NORTH + 0.1 },
  { x: BENCH.x, z: BENCH.z, w: BENCH.w, d: BENCH.d },
  ...CHURCH,
  ...fence().solids,
  ...props().solids,
  { x: FX + HOUSE.front + 4.9, z: FZ, w: 9.8, d: 12.9 },
  ...solidsAround(PLACES.campfire.x, PLACES.campfire.z),
]

/** Whether a point is inside a solid, with `spare` metres to spare */
function inside(p: Pt, solid: Solid, spare: number): boolean {
  if ('r' in solid) return Math.hypot(p.x - solid.x, p.z - solid.z) < solid.r + spare
  const [c, s] = [Math.cos(solid.turn ?? 0), Math.sin(solid.turn ?? 0)]
  const [u, v] = [(p.x - solid.x) * c - (p.z - solid.z) * s, (p.x - solid.x) * s + (p.z - solid.z) * c]
  return Math.abs(u) < solid.w / 2 + spare && Math.abs(v) < solid.d / 2 + spare
}
const blocked = (p: Pt, spare = 0.12) => SOLIDS.some((solid) => inside(p, solid, spare))
const onFoot = (plan: LadPlan) => !plan.perch

describe('the thirteen lads', () => {
  it('are thirteen, each with a plan of his own', () => {
    expect(ALL_PLANS.map((plan) => plan.name)).toEqual([...LADS])
    expect(new Set(ALL_PLANS.map((plan) => plan.motion)).size).toBe(13)
    for (const plan of ALL_PLANS) expect(plan.size).toBeLessThan(1.15)
    expect(PLANS.Stúfur.size).toBeLessThan(0.8)
  })

  it('stand on dry, walkable ground clear of everything solid, with room to be walked up to', () => {
    for (const plan of ALL_PLANS.filter(onFoot)) {
      const spots = plan.beat ? [-1, 0, 1].map((k) => ({ x: plan.spot.x + plan.beat!.dx * k, z: plan.spot.z + plan.beat!.dz * k })) : [plan.spot]
      for (const spot of spots) {
        expect(blocked(spot), `${plan.name} stands in something`).toBe(false)
        expect(groundAt(spot.x, spot.z), plan.name).toBeGreaterThan(SEA_LEVEL + 1)
        expect(Math.hypot(spot.x, spot.z), plan.name).toBeLessThan(WORLD_RADIUS - 30)
      }
      // Somebody can come within the distance he runs at from at least half the compass
      const ways = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2).filter((a) => !blocked({ x: plan.spot.x + Math.sin(a) * (FLEE - 0.5), z: plan.spot.z + Math.cos(a) * (FLEE - 0.5) }, 0.35))
      expect(ways.length, plan.name).toBeGreaterThanOrEqual(8)
    }
  })

  it('have somewhere to hide that is not inside anything, from wherever the walker comes', () => {
    const out: Pt = { x: 0, z: 0 }
    for (const plan of ALL_PLANS.filter((p) => onFoot(p) && !p.trails)) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const walker = { x: plan.spot.x + Math.sin(a) * 5, z: plan.spot.z + Math.cos(a) * 5 }
        hideAt(plan, walker, out)
        const own = plan.cover.kind === 'round' ? plan.cover : null
        const others = SOLIDS.filter((solid) => !own || Math.hypot(solid.x - own.x, solid.z - own.z) > own.r)
        expect(others.some((solid) => inside(out, solid, 0.1)), `${plan.name} hides inside something`).toBe(false)
        if (own) expect(Math.hypot(out.x - walker.x, out.z - walker.z)).toBeGreaterThan(Math.hypot(own.x - walker.x, own.z - walker.z))
        expect(Math.hypot(out.x - plan.spot.x, out.z - plan.spot.z), plan.name).toBeLessThan(9)
      }
    }
  })

  it('keep to the roof when that is where they are', () => {
    const plan = PLANS.Ketkrókur
    expect(onCabinRoof(plan.spot.x, plan.spot.z)).toBe(true)
    const out: Pt = { x: 0, z: 0 }
    for (let i = 0; i < 12; i++) {
      hideAt(plan, { x: Math.sin(i) * 9, z: 2 + Math.cos(i) * 9 }, out)
      expect(onCabinRoof(out.x, out.z)).toBe(true)
    }
    expect(floorOf(plan)(plan.spot.x, plan.spot.z)).toBeGreaterThan(2.6)
    const rafters = PLANS.Bjúgnakrækir
    expect(floorOf(rafters)(rafters.spot.x, rafters.spot.z) - groundAt(rafters.spot.x, rafters.spot.z)).toBeCloseTo(HOUSE.ridge, 1)
  })

  it('are one skinned mesh each, every corner on one bone, in a ball they cannot leave', () => {
    for (const plan of ALL_PLANS) {
      const shape = skinned([...ladPieces(plan.build), ...heldBy(plan.name)], 1)
      const { skinIndex, skinWeight, position } = shape.attributes
      expect(position.count / 3).toBeLessThan(4500)
      for (let i = 0; i < position.count; i += 97) {
        expect(skinIndex.getX(i)).toBeLessThan(BONES.length)
        expect(skinWeight.getX(i)).toBe(1)
      }
      const rig = standUp(shape, new THREE.MeshStandardMaterial(), plan.size)
      expect(rig.mesh.skeleton.bones).toHaveLength(BONES.length)
      expect(rig.mesh.frustumCulled).toBe(true)
      shape.computeBoundingBox()
      expect(rig.mesh.boundingSphere?.containsPoint(shape.boundingBox!.min)).toBe(true)
      expect(rig.mesh.boundingSphere?.containsPoint(shape.boundingBox!.max)).toBe(true)
      expect(standingBy(plan.name).length).toBeLessThan(12)
    }
  })
})

const stance = (more: Partial<Stance>): Stance => ({ motion: 'slam', work: 0, speed: 0, stride: 0, crouch: 0, peek: 0, gaze: 0, ...more })

describe('how a lad holds himself', () => {
  it('gives every mischief a pose that moves and keeps its feet on the ground', () => {
    for (const plan of ALL_PLANS) {
      const [a, b] = [poseFor(stance({ motion: plan.motion, work: 0.4 }), atEase()), poseFor(stance({ motion: plan.motion, work: 1.7 }), atEase())]
      expect(CHANNELS.some((name) => Math.abs(a[name] - b[name]) > 0.02), plan.motion).toBe(true)
      for (const pose of [a, b]) {
        expect(settle(pose)).toBeLessThanOrEqual(1e-9)
        expect(settle(pose)).toBeGreaterThan(-0.3)
        for (const name of CHANNELS) expect(Math.abs(pose[name])).toBeLessThan(3.2)
      }
    }
  })

  it('squats lower than it stands, and stops dead when its work stops', () => {
    const up = poseFor(stance({ motion: 'peer' }), atEase())
    const down = poseFor(stance({ motion: 'peer', crouch: 1 }), atEase())
    expect(settle(down)).toBeLessThan(settle(up) - 0.15)
    expect(poseFor(stance({ work: 2 }), atEase())).toEqual(poseFor(stance({ work: 2 }), atEase()))
  })

  it('swings the door slowly open and flings it shut', () => {
    expect(doorAjar(0)).toBe(0)
    expect(doorAjar(SLAM.opens)).toBeGreaterThan(1)
    expect(doorAjar(SLAM.held)).toBeGreaterThan(1)
    expect(doorAjar(SLAM.shut + 0.01)).toBe(0)
    expect(doorAjar(SLAM.round - 0.1)).toBe(0)
    expect(doorAjar(SLAM.round + 1)).toBeCloseTo(doorAjar(1))
    // Shutting takes a fraction of the time opening does
    expect(SLAM.shut - SLAM.held).toBeLessThan(SLAM.opens / 5)
  })

  it('sets the bones without leaving a number that is not one', () => {
    const plan = PLANS.Hurðaskellir
    const rig = standUp(skinned(ladPieces(plan.build)), new THREE.MeshStandardMaterial(), plan.size)
    const now = atEase()
    for (let i = 0; i < 30; i++) apply(rig, now, poseFor(stance({ work: i * 0.2, crouch: i > 20 ? 1 : 0, speed: i > 10 ? 3 : 0, stride: i * 0.3 }), atEase()), 1 / 30)
    rig.root.updateMatrixWorld(true)
    for (const bone of rig.mesh.skeleton.bones) expect(bone.matrixWorld.elements.every(Number.isFinite)).toBe(true)
    expect(rig.bones.hips.position.y).toBeLessThan(0.4)
  })
})

/** Runs a mind for some seconds with the walker standing at a point, looking at him or not */
function run(mind: LadMind, seconds: number, walker: Pt, watching = 0) {
  for (let t = 0; t < seconds; t += 1 / 30) mind.update(1 / 30, { ...walker, watching })
}

describe('a shy lad', () => {
  const far = (plan: LadPlan): Pt => ({ x: plan.spot.x + 30, z: plan.spot.z + 3 })

  it('gets on with his mischief when nobody is near, and stops dead when stared at', () => {
    const mind = new LadMind(PLANS.Hurðaskellir)
    const walker = { x: mind.x + 12, z: mind.z }
    run(mind, 3, walker)
    expect(mind.state).toBe('busy')
    expect(mind.work).toBeCloseTo(3, 1)
    run(mind, 1, walker, 1)
    expect(mind.state).toBe('frozen')
    const done = mind.work
    run(mind, 4, walker, 1)
    expect(mind.work).toBe(done)
    run(mind, 2, walker, 0.5)
    expect(mind.state).toBe('busy')
    // From too far off a stare is not felt
    run(mind, 3, far(mind.plan), 1)
    expect(mind.state).toBe('busy')
  })

  it('runs behind his cover when somebody comes near, squats, peeks, and ducks again when looked at', () => {
    for (const plan of ALL_PLANS.filter((p) => !p.trails)) {
      const mind = new LadMind(plan)
      const walker = { x: plan.spot.x - Math.sin(plan.facing) * (FLEE - 1), z: plan.spot.z - Math.cos(plan.facing) * (FLEE - 1) }
      run(mind, 0.2, walker)
      expect(mind.state, plan.name).toBe('fleeing')
      expect(mind.speed).toBeGreaterThan(2)
      run(mind, 5, walker)
      expect(['hidden', 'peeking'], plan.name).toContain(mind.state)
      const cover = plan.cover
      if (cover.kind === 'round') {
        // The cover is between him and the walker
        const [toCover, toLad] = [Math.hypot(cover.x - walker.x, cover.z - walker.z), Math.hypot(mind.x - walker.x, mind.z - walker.z)]
        expect(toLad, plan.name).toBeGreaterThan(toCover)
      } else expect(cover.spots.some((spot) => Math.hypot(spot.x - mind.x, spot.z - mind.z) < 0.2), plan.name).toBe(true)
      run(mind, 2, walker)
      expect(mind.state, plan.name).toBe('peeking')
      expect(mind.crouch).toBeLessThan(0.5)
      run(mind, 1.2, walker, 1)
      expect(mind.state, plan.name).toBe('hidden')
      expect(mind.crouch).toBeGreaterThan(0.8)
    }
  })

  it('keeps a round cover between himself and whoever walks round it', () => {
    const plan = PLANS.Gluggagægir
    const cover = plan.cover as Extract<LadPlan['cover'], { kind: 'round' }>
    const mind = new LadMind(plan)
    run(mind, 4, { x: plan.spot.x + 3, z: plan.spot.z - 3 })
    for (let i = 0; i < 40; i++) {
      const a = i * 0.08
      const walker = { x: cover.x + Math.sin(a) * 3.5, z: cover.z + Math.cos(a) * 3.5 }
      run(mind, 0.25, walker)
      if (i < 6) continue
      const along = ((mind.x - cover.x) * (walker.x - cover.x) + (mind.z - cover.z) * (walker.z - cover.z)) / 3.5
      expect(along).toBeLessThan(0)
    }
  })

  it('comes back and takes up where he left off once the coast is clear', () => {
    for (const plan of ALL_PLANS.filter((p) => !p.trails)) {
      const mind = new LadMind(plan)
      run(mind, 2, far(plan))
      run(mind, 6, { x: plan.spot.x + 2, z: plan.spot.z + 2 })
      const done = mind.work
      expect(done).toBeLessThan(2.2)
      run(mind, 14, far(plan))
      expect(mind.state, plan.name).toBe('busy')
      expect(mind.work).toBeGreaterThan(done)
      const reach = plan.beat ? Math.hypot(plan.beat.dx, plan.beat.dz) : 0
      expect(Math.hypot(mind.x - plan.spot.x, mind.z - plan.spot.z), plan.name).toBeLessThan(reach + 0.2)
      expect(SAFE).toBeGreaterThan(FLEE + 2)
    }
  })

  it('goes round the church by its front corner, never through its wall', () => {
    const plan = PLANS.Hurðaskellir
    const mind = new LadMind(plan)
    const walker = { x: plan.spot.x + 4, z: plan.spot.z }
    const church = CHURCH[0]
    for (let t = 0; t < 8; t += 1 / 30) {
      mind.update(1 / 30, { ...walker, watching: 0 })
      expect(inside(mind, church, -0.05)).toBe(false)
    }
    expect(['hidden', 'peeking']).toContain(mind.state)
  })
})

describe('the one who follows', () => {
  const free = (_from: Pt, to: Pt) => to

  it('takes no notice until somebody has come by, then keeps a little way behind them', () => {
    const plan = PLANS.Kertasníkir
    const mind = new TrailMind(plan)
    for (let t = 0; t < 5; t += 1 / 30) mind.update(1 / 30, { x: plan.spot.x + 40, z: plan.spot.z, watching: 0 }, free)
    expect(Math.hypot(mind.x - plan.spot.x, mind.z - plan.spot.z)).toBe(0)
    let walker = { x: plan.spot.x + 10, z: plan.spot.z }
    for (let t = 0; t < 40; t += 1 / 30) {
      walker = { x: walker.x + 1.4 / 30, z: walker.z }
      mind.update(1 / 30, { ...walker, watching: 0 }, free)
    }
    const behind = Math.hypot(mind.x - walker.x, mind.z - walker.z)
    expect(behind).toBeGreaterThan(SHY)
    expect(behind).toBeLessThan(16)
    expect(mind.x).toBeGreaterThan(plan.spot.x + 30)
  })

  it('stops when looked at and backs away when come for, facing the light', () => {
    const plan = PLANS.Kertasníkir
    const mind = new TrailMind(plan)
    const walker = { x: plan.spot.x + 14, z: plan.spot.z }
    for (let t = 0; t < 1; t += 1 / 30) mind.update(1 / 30, { ...walker, watching: 0 }, free)
    const at = mind.x
    for (let t = 0; t < 3; t += 1 / 30) mind.update(1 / 30, { ...walker, watching: 1 }, free)
    expect(mind.state).toBe('frozen')
    expect(mind.x - at).toBeLessThan(0.4)
    const close = { x: mind.x + 4, z: mind.z }
    for (let t = 0; t < 2; t += 1 / 30) mind.update(1 / 30, { ...close, watching: 1 }, free)
    expect(Math.hypot(mind.x - close.x, mind.z - close.z)).toBeGreaterThan(SHY - 0.3)
    expect(Math.abs(Math.sin(mind.heading) - 1)).toBeLessThan(0.1)
  })
})

describe('the Yule Cat', () => {
  it('only ever stands on the rim, out of reach, on land', () => {
    expect(PERCHES.length).toBeGreaterThan(8)
    for (const perch of PERCHES) {
      expect(Math.hypot(perch.x, perch.z)).toBeGreaterThan(WORLD_RADIUS - 20 + 10)
      expect(perch.y).toBeGreaterThan(SEA_LEVEL + 3)
    }
  })

  it('shows where the walker is looking, and never near them', () => {
    for (const walker of [{ x: 0, z: 6, fx: 0, fz: 1 }, { x: 60, z: 60, fx: 0.3, fz: -0.95 }, { x: -70, z: 50, fx: 1, fz: 0 }, { x: 0, z: 100, fx: 0, fz: 1 }]) {
      const perch = perchFor(walker)
      expect(Math.hypot(perch.x - walker.x, perch.z - walker.z)).toBeGreaterThan(KEEP_AWAY + 10)
    }
    // Facing south from the cabin door, it is to the south
    expect(perchFor({ x: 0, z: 6, fx: 0, fz: 1 }).z).toBeGreaterThan(90)
    expect(perchFor({ x: 0, z: 6, fx: 1, fz: 0 }).x).toBeGreaterThan(90)
  })

  it('opens its eyes first, stands a few seconds, and is away most of the time', () => {
    expect(showing(0)).toEqual({ round: -1, eyes: 0, body: 0 })
    const early = showing(SHOWING.first + 1)
    expect(early.eyes).toBe(1)
    expect(early.body).toBe(0)
    const full = showing(SHOWING.first + SHOWING.eyes + SHOWING.rises + 2)
    expect(full).toEqual({ round: 0, eyes: 1, body: 1 })
    expect(showing(SHOWING.first + 30).eyes).toBe(0)
    expect(showing(SHOWING.first + SHOWING.every + 1).round).toBe(1)
    let shown = 0
    for (let t = 0; t < 1000; t++) if (showing(t).eyes > 0) shown++
    expect(shown / 1000).toBeLessThan(0.16)
    expect(shown).toBeGreaterThan(60)
  })
})

describe('what Yule costs', () => {
  it('thins out on devices to be spared, and never to nothing', () => {
    const [high, medium, low, minimal] = (['high', 'medium', 'low', 'minimal'] as const).map(yuleTier)
    for (const key of ['sparks', 'dancers', 'prints'] as const) {
      expect(high[key]).toBeGreaterThanOrEqual(medium[key])
      expect(medium[key]).toBeGreaterThan(low[key])
      expect(low[key]).toBeGreaterThan(minimal[key])
      expect(minimal[key]).toBeGreaterThan(0)
    }
    expect(minimal.sparks).toBeLessThanOrEqual(high.sparks / 4)
    expect(thrift.on).toBe(true)
  })

  it('lays the boot prints on the snow, a short pace apart, left and right, leading away from the window', () => {
    const prints = trail(120)
    expect(prints).toHaveLength(120)
    expect(trail(36)).toHaveLength(36)
    prints.forEach((print, i) => {
      expect(print.y).toBeCloseTo(groundAt(print.x, print.z), 6)
      expect(blocked(print, 0), `print ${i} is in something`).toBe(false)
      if (i) expect(Math.hypot(print.x - prints[i - 1].x, print.z - prints[i - 1].z)).toBeLessThan(PACE * 1.6)
      if (i) expect(print.left).not.toBe(prints[i - 1].left)
    })
    expect(Math.hypot(prints[0].x, prints[0].z - Z_NORTH)).toBeLessThan(2.5)
    expect(prints[119].z).toBeGreaterThan(prints[0].z + 15)
    expect(prints[119].x).toBeLessThan(-8)
  })
})
