import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../random'
import { CatMind, LEAP, NECK, PURR, STROLL } from './catMind'
import { DOG, SHY, SPOTS, inFold, yardStep, type Pt } from './catSpots'
import { FX, FZ, HOUSE, PEN } from './farmLayout'

const FAR: Pt = { x: FX - 60, z: FZ }
const run = (cat: CatMind, seconds: number, visitor: Pt = FAR, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.05) {
    cat.update(0.05, visitor, yardStep)
    each?.()
  }
}

describe('where the cat sits', () => {
  it('is in the yard: outside the fold, in front of the houses, away from the dog', () => {
    for (const spot of SPOTS) {
      for (const p of [spot, spot.foot ?? spot]) {
        expect(inFold(p)).toBe(false)
        expect(p.x - FX).toBeGreaterThan(PEN.x1 + 0.4)
        expect(p.x - FX).toBeLessThan(HOUSE.front - 0.35)
        expect(Math.hypot(p.x - DOG.x, p.z - DOG.z)).toBeGreaterThan(SHY + 1)
      }
    }
  })

  it('has one perch to leap onto', () => {
    expect(SPOTS.filter((s) => s.up && s.foot).length).toBe(1)
  })
})

describe('a step in the yard', () => {
  it('never ends in the fold, wherever it was meant to', () => {
    const from = { x: FX + PEN.x1 + 0.5, z: FZ }
    for (let k = 0; k < 40; k++) {
      const to = { x: FX + PEN.x1 + 0.5 - k * 0.05, z: FZ + (k % 5) * 0.1 }
      expect(inFold(yardStep(from, to))).toBe(false)
    }
  })

  it('goes round the dog rather than over it', () => {
    const got = yardStep({ x: DOG.x, z: DOG.z + 2 }, { x: DOG.x + 0.1, z: DOG.z + 0.5 })
    expect(Math.hypot(got.x - DOG.x, got.z - DOG.z)).toBeCloseTo(SHY, 5)
  })
})

describe('the cat', () => {
  it('starts sat on the hay, up off the ground', () => {
    const cat = new CatMind(SPOTS, seededRandom(1))
    expect(cat.mood).toBe('sit')
    expect(cat.sit).toBe(1)
    expect(cat.lift).toBeCloseTo(SPOTS[0].up ?? 0)
  })

  it('gets up in the end, leaps down, strolls to another place and sits there', () => {
    const cat = new CatMind(SPOTS, seededRandom(2))
    const seen = new Set<string>()
    let fastest = 0
    let highest = 0
    const settled = () => cat.spot !== 0 && cat.mood === 'sit' && cat.sit === 1
    for (let t = 0; t < 300 && !settled(); t += 0.05) {
      cat.update(0.05, FAR, yardStep)
      seen.add(cat.mood)
      fastest = Math.max(fastest, cat.speed)
      highest = Math.max(highest, cat.lift)
      if (cat.mood === 'walk') expect(cat.sit).toBe(0)
    }
    expect([...seen].sort()).toEqual(['leap', 'sit', 'walk'])
    expect(fastest).toBeCloseTo(STROLL, 1)
    // Over the top of the bale on its way down, but not by much
    expect(highest).toBeLessThan((SPOTS[0].up ?? 0) + LEAP.over + 0.01)
    expect(cat.spot).not.toBe(0)
    expect(cat.mood).toBe('sit')
    const home = SPOTS[cat.spot]
    expect(Math.hypot(cat.x - home.x, cat.z - home.z)).toBeLessThan(0.1)
    expect(cat.lift).toBe(0)
    expect(cat.sit).toBe(1)
  })

  it('in an hour of wandering never sets foot in the fold or on the dog, and comes back up onto the hay', () => {
    const cat = new CatMind(SPOTS, seededRandom(7))
    const visited = new Set<number>()
    let perched = 0
    run(cat, 3600, FAR, () => {
      expect(inFold(cat)).toBe(false)
      if (cat.mood !== 'leap') expect(Math.hypot(cat.x - DOG.x, cat.z - DOG.z)).toBeGreaterThan(SHY - 0.01)
      visited.add(cat.spot)
      if (cat.mood === 'sit' && cat.spot === 0 && cat.lift > 1) perched += 1
    })
    expect(visited.size).toBe(SPOTS.length)
    expect(perched).toBeGreaterThan(0)
  })

  it('gathers itself, leaps up over the end of the bale as a thrown thing flies, and lands gathered', () => {
    const [perch, foot] = [SPOTS[0], SPOTS[0].foot ?? SPOTS[0]]
    const cat = new CatMind([perch, { ...foot, heading: 0 }], () => 0, 1)
    const [up, reach] = [perch.up ?? 0, Math.hypot(perch.x - foot.x, perch.z - foot.z)]
    let [gathered, top, landed, was, fell] = [0, 0, -1, 0, 0]
    for (let t = 0; t < 40 && !(cat.mood === 'sit' && cat.spot === 0); t += 1 / 60) {
      const before = cat.lift
      cat.update(1 / 60, FAR, yardStep)
      if (cat.mood !== 'leap') continue
      // On the ground until it is right down on its haunches
      if (cat.lift === 0) gathered = Math.max(gathered, cat.crouch)
      else if (before === 0) expect(gathered).toBe(1)
      // The bale is a metre long and the cat sits on the middle of it: by its end the paws are higher than its top
      const along = Math.hypot(cat.x - foot.x, cat.z - foot.z)
      if (along > reach - 0.5) expect(cat.lift).toBeGreaterThan(up)
      // Nothing carries it: it only ever slows on the way up and quickens on the way down
      const rose = cat.lift - before
      if (before > 0 && was !== 0) fell = Math.max(fell, rose - was)
      was = before > 0 ? rose : 0
      top = Math.max(top, cat.lift)
      landed = cat.crouch
    }
    expect(fell).toBeLessThan(1e-9)
    expect(top).toBeCloseTo(up + LEAP.over, 2)
    expect(landed).toBeCloseTo(LEAP.lands, 1)
    expect(cat.lift).toBe(up)
    for (let t = 0; t < 1; t += 1 / 60) cat.update(1 / 60, FAR, yardStep)
    expect(cat.crouch).toBe(0)
  })

  it('sits down where it is when something bars the way', () => {
    const cat = new CatMind(SPOTS, seededRandom(3), 1)
    const start = { x: cat.x, z: cat.z }
    let gaveUp = 0
    for (let t = 0; t < 200; t += 0.05) {
      cat.update(0.05, FAR, (from) => from)
      if (cat.mood === 'sit' && cat.spot === -1 && cat.sit === 1) gaveUp += 1
    }
    expect(gaveUp).toBeGreaterThan(0)
    expect([cat.x, cat.z]).toEqual([start.x, start.z])
  })

  it('watches whoever is near, as far as its neck turns, and not those far off', () => {
    const cat = new CatMind(SPOTS, seededRandom(4), 1)
    const behind = { x: cat.x - Math.sin(cat.heading) * 3, z: cat.z - Math.cos(cat.heading) * 3 + 0.4 }
    run(cat, 3, behind)
    expect(Math.abs(cat.look.yaw)).toBeCloseTo(NECK, 2)
    const beside = { x: cat.x + Math.cos(cat.heading) * 2, z: cat.z - Math.sin(cat.heading) * 2 }
    run(cat, 3, beside)
    expect(cat.look.yaw).toBeCloseTo(Math.PI / 2 > NECK ? NECK : Math.PI / 2, 1)
    expect(cat.look.pitch).toBeGreaterThan(0.2)
    run(cat, 3, FAR)
    expect(cat.look.yaw).toBe(0)
  })

  it('purrs once for a stroke, pushes its back up, and stays put while it does', () => {
    const cat = new CatMind(SPOTS, seededRandom(5), 1)
    cat.stroke()
    expect(cat.said()).toEqual(['purr'])
    expect(cat.said()).toEqual([])
    run(cat, 2)
    expect(cat.arch).toBe(1)
    expect(cat.mood).toBe('sit')
    run(cat, PURR)
    expect(cat.arch).toBe(0)
    expect(cat.purring).toBe(0)
  })

  it('stops for a stroke in the middle of a stroll, and walks on afterwards', () => {
    const cat = new CatMind(SPOTS, seededRandom(6), 1)
    let t = 0
    while (!(cat.mood === 'walk' && cat.speed > 0.5) && t++ < 4000) cat.update(0.05, FAR, yardStep)
    expect(cat.mood).toBe('walk')
    cat.stroke()
    run(cat, 1.5)
    expect(cat.speed).toBe(0)
    run(cat, PURR)
    expect(cat.speed).toBeGreaterThan(0)
  })

  it('flicks its tail every so often', () => {
    const cat = new CatMind(SPOTS, seededRandom(8), 1)
    let flicks = 0
    let last = 0
    run(cat, 60, FAR, () => {
      if (cat.flick > last) flicks += 1
      last = cat.flick
    })
    expect(flicks).toBeGreaterThan(5)
    expect(flicks).toBeLessThan(40)
  })
})
