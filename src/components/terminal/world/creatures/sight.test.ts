import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { Actor } from './actor'
import { SHADOWS_TO, View, Watch } from './sight'
import { thrift } from './thrift'

/** A one-bone animal a metre across, standing on the ground */
function animal() {
  const bone = new THREE.Bone()
  const scene = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial())
  mesh.add(bone)
  mesh.bind(new THREE.Skeleton([bone]))
  mesh.castShadow = true
  scene.add(mesh)
  const actor = new Actor({ scene, animations: [] })
  return { actor, mesh: actor.root.children[0] as THREE.SkinnedMesh }
}

/** A walker at the origin, eyes 1.6 m up, looking the way of `yaw` (0 looks down -z) */
function looking(yaw: number, quality: 'high' | 'low' = 'high') {
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 1600)
  camera.position.set(0, 1.6, 0)
  camera.rotation.set(0, yaw, 0)
  return new View().from(camera, quality)
}

/** Seconds posed, and how often, over so many sixtieths */
function run(watch: Watch, view: View, frames: number) {
  let [posed, time] = [0, 0]
  for (let i = 0; i < frames; i++) {
    const due = watch.take(view, 1 / 60)
    if (due > 0) posed += 1
    time += due
  }
  return { posed, time }
}

afterEach(() => void (thrift.on = true))

describe('the ball an actor is culled by', () => {
  it('is fixed, holds the animal with room to move, and has culling switched on', () => {
    const { mesh } = animal()
    expect(mesh.frustumCulled).toBe(true)
    const ball = mesh.boundingSphere as THREE.Sphere
    expect(ball.center.y).toBeCloseTo(0.5, 1)
    expect(ball.radius).toBeGreaterThan(Math.sqrt(0.75) * 1.4)
    expect(ball.radius).toBeLessThan(2)
  })

  it('is each copy\'s own, though measured once for the model', () => {
    const [a, b] = [animal(), animal()]
    expect(a.mesh.boundingSphere).not.toBe(b.mesh.boundingSphere)
  })
})

describe('an animal\'s share of the walker\'s attention', () => {
  it('is posed on every frame when it stands close in front', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, -10)
    const watch = new Watch(actor.root)
    const { posed, time } = run(watch, looking(0), 60)
    expect(posed).toBe(60)
    expect(time).toBeCloseTo(1, 5)
    expect(watch.seen).toBe(true)
    expect(watch.away).toBeGreaterThan(9)
  })

  it('is stood up once whoever looks, and then left alone behind the walker\'s back', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, 40)
    const watch = new Watch(actor.root)
    expect(run(watch, looking(0), 120).posed).toBe(1)
    expect(watch.seen).toBe(false)
  })

  it('is posed on the very frame it comes back into the picture, with the time it is owed and no more than a second', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, 40)
    const watch = new Watch(actor.root)
    run(watch, looking(0), 30)
    expect(watch.take(looking(Math.PI), 1 / 60)).toBeCloseTo(30 / 60, 5)
    run(watch, looking(0), 600)
    expect(watch.take(looking(Math.PI), 1 / 60)).toBe(1)
  })

  it('counts as seen a little outside the picture, so one frame\'s turn cannot catch it unposed', () => {
    const { actor } = animal()
    // The picture's edge is 34.6 degrees off the middle; this stands 45 degrees off
    actor.root.position.set(-30, 0, -30)
    const watch = new Watch(actor.root)
    run(watch, looking(0), 2)
    expect(watch.seen).toBe(true)
    actor.root.position.set(-40, 0, 5)
    run(watch, looking(0), 2)
    expect(watch.seen).toBe(false)
  })

  it('is always posed right beside the walker, wherever they look', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, 3)
    expect(run(new Watch(actor.root), looking(0), 60).posed).toBe(60)
  })

  it('is posed less often from far off, and loses no time by it', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, -80)
    const { posed, time } = run(new Watch(actor.root), looking(0), 600)
    expect(posed).toBeGreaterThan(180)
    expect(posed).toBeLessThan(220)
    expect(time).toBeCloseTo(10, 1)
  })

  it('is posed half as often on a device that has to be spared', () => {
    const { actor } = animal()
    actor.root.position.set(0, 0, -80)
    const { posed, time } = run(new Watch(actor.root), looking(0, 'low'), 600)
    expect(posed).toBeGreaterThan(90)
    expect(posed).toBeLessThan(110)
    // All but what the last wait still holds
    expect(10 - time).toBeLessThan(0.11)
  })

  it('throws a shadow only where the moon\'s shadows reach, where it could show, and where the device draws any', () => {
    const { actor, mesh } = animal()
    const watch = new Watch(actor.root)
    actor.root.position.set(0, 0, -10)
    watch.take(looking(0), 1 / 60)
    expect(mesh.castShadow).toBe(true)
    watch.take(looking(0, 'low'), 1 / 60)
    expect(mesh.castShadow).toBe(false)
    watch.take(looking(0), 1 / 60)
    expect(mesh.castShadow).toBe(true)
    actor.root.position.set(0, 0, -(SHADOWS_TO + 10))
    watch.take(looking(0), 1 / 60)
    expect(mesh.castShadow).toBe(false)
    actor.root.position.set(0, 0, 20)
    watch.take(looking(0), 1 / 60)
    expect(mesh.castShadow).toBe(false)
  })

  it('never gives a shadow to what was not made to throw one', () => {
    const { actor, mesh } = animal()
    mesh.castShadow = false
    actor.root.position.set(0, 0, -10)
    new Watch(actor.root).take(looking(0), 1 / 60)
    expect(mesh.castShadow).toBe(false)
  })

  it('poses everything on every frame when thrift is switched off (a film strip taken from elsewhere)', () => {
    thrift.on = false
    const { actor } = animal()
    actor.root.position.set(0, 0, 90)
    expect(run(new Watch(actor.root), looking(0), 60).posed).toBe(60)
  })

  it('reaches as far as the animal is big, scaled with its root', () => {
    const { actor } = animal()
    actor.root.scale.setScalar(30)
    // Its middle is well outside the picture, its flank is not
    actor.root.position.set(-60, 0, -20)
    const watch = new Watch(actor.root)
    run(watch, looking(0), 2)
    expect(watch.seen).toBe(true)
  })
})
