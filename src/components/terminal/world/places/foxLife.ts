import { FoxBrain, startNear, type FoxWorld, type Pt } from './foxBrain'
import { kickSnow, leavePrint } from './foxEffects'
import { gaitFor, touchdowns } from './foxGait'
import { aim, apply, ease, newPose } from './foxPose'
import { LEGS, type FoxUniforms } from './foxRig'

/** The fox as a whole: the brain that decides, the pose that follows, and what it leaves in the snow */
export class FoxLife {
  readonly brain: FoxBrain
  private pose = newPose()
  private target = newPose()
  private before = 0
  private down = [false, false, false, false]
  private burst = 0

  constructor(visitor: Pt, ground: FoxWorld['ground'], random?: () => number) {
    this.brain = new FoxBrain(startNear(visitor, ground), random)
    this.burst = this.brain.burst.count
  }

  step(dt: number, time: number, w: FoxWorld, uniforms: FoxUniforms) {
    const b = this.brain
    b.update(dt, w)
    aim(this.target, b, time)
    ease(this.pose, this.target, Math.min(dt, 0.1), b.speed > 0.3)
    apply(this.pose, uniforms)
    this.footfalls(time, w.ground)
    if (b.burst.count !== this.burst) {
      this.burst = b.burst.count
      kickSnow(b.burst.x, w.ground(b.burst.x, b.burst.z), b.burst.z, b.burst.power)
    }
  }

  /** A mark for every paw that lands, and a kick of snow from the hind ones at a gallop */
  private footfalls(time: number, ground: FoxWorld['ground']) {
    const b = this.brain
    if (b.speed > 0.4 && b.act === 'move') {
      const reach = gaitFor(b.speed).reach
      const [s, c] = [Math.sin(b.heading), Math.cos(b.heading)]
      const hits = touchdowns(this.before, b.phase, b.speed, this.down)
      for (let leg = 0; leg < 4; leg++) {
        if (!hits[leg]) continue
        const [lx, lz] = [LEGS[leg].hip[0], LEGS[leg].hip[2] + 0.23 * Math.sin(reach)]
        const [x, z] = [b.x + lx * c + lz * s, b.z - lx * s + lz * c]
        leavePrint(x, z, b.heading, time)
        if (leg >= 2 && b.speed > 5) kickSnow(x, ground(x, z), z, 0.14)
      }
    }
    this.before = b.phase
  }
}
