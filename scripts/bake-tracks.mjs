/**
 * Thins the animation of a baked creature: a rig exported from a film tool writes a track for every joint in every
 * clip, moving or not, and each track costs a few hundred bytes of bookkeeping before its first key.
 * `settle(doc, slack)` drops the tracks that never leave the pose the skeleton rests in, thins the keys of the joints
 * that slide (not turn) down to `slack` metres, and writes the turns that are left in half the bytes. Used by bake-creatures.mjs for recipes that set `slack`.
 */

/** Degrees a joint may be turned from rest all clip long and still count as resting */
const STILL_TURN = 0.15
/** Share of its size a joint may be scaled from rest and still count as resting */
const STILL_SCALE = 1e-3

/** How far key `i` of a track is from the resting value: degrees for a turn, the track's own units otherwise */
function away(path, output, i, rest, scratch) {
  const e = output.getElement(i, scratch)
  if (path !== 'rotation') return Math.hypot(e[0] - rest[0], e[1] - rest[1], e[2] - rest[2])
  const dot = Math.abs(e[0] * rest[0] + e[1] * rest[1] + e[2] * rest[2] + e[3] * rest[3])
  return (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI
}

/** The keys of a sliding track worth keeping: a key goes when a straight line between its neighbours is within `tolerance` of it */
function worthKeeping(input, output, tolerance) {
  const count = input.getCount()
  const kept = [0]
  const a = []
  const b = []
  const e = []
  const fits = (from, to) => {
    output.getElement(from, a)
    output.getElement(to, b)
    const t0 = input.getScalar(from)
    const span = input.getScalar(to) - t0 || 1
    for (let i = from + 1; i < to; i++) {
      const t = (input.getScalar(i) - t0) / span
      output.getElement(i, e)
      if (Math.hypot(a[0] + (b[0] - a[0]) * t - e[0], a[1] + (b[1] - a[1]) * t - e[1], a[2] + (b[2] - a[2]) * t - e[2]) > tolerance) return false
    }
    return true
  }
  for (let i = 1; i < count - 1; i++) if (!fits(kept[kept.length - 1], i + 1)) kept.push(i)
  if (count > 1) kept.push(count - 1)
  return kept
}

/** Gives a sampler accessors of its own holding only the keys in `kept` */
function thin(doc, sampler, kept) {
  const input = sampler.getInput()
  const output = sampler.getOutput()
  const times = new Float32Array(kept.length)
  const values = new Float32Array(kept.length * 3)
  const e = []
  kept.forEach((key, i) => {
    times[i] = input.getScalar(key)
    values.set(output.getElement(key, e), i * 3)
  })
  sampler.setInput(doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(input.getBuffer()))
  sampler.setOutput(doc.createAccessor().setType('VEC3').setArray(values).setBuffer(output.getBuffer()))
}

/** Turns are written as four 16-bit numbers instead of four floats: half the bytes, and exact to a hundredth of a degree */
function pack(doc, sampler) {
  const output = sampler.getOutput()
  if (output.getComponentType() !== 5126) return
  const from = output.getArray()
  const packed = new Int16Array(from.length)
  for (let i = 0; i < from.length; i++) packed[i] = Math.round(Math.max(-1, Math.min(1, from[i])) * 32767)
  sampler.setOutput(doc.createAccessor().setType('VEC4').setArray(packed).setNormalized(true).setBuffer(output.getBuffer()))
}

/**
 * `slack` is in metres of the finished animal and `scale` is what one unit of the skeleton comes to in those metres.
 * Returns how many tracks were dropped and how many keys were thinned away, for the log.
 */
export function settle(doc, slack, scale) {
  const still = { translation: slack / scale, scale: STILL_SCALE, rotation: STILL_TURN }
  const scratch = []
  let dropped = 0
  let thinned = 0
  for (const clip of doc.getRoot().listAnimations()) {
    for (const channel of clip.listChannels()) {
      const node = channel.getTargetNode()
      const path = channel.getTargetPath()
      const sampler = channel.getSampler()
      if (!node || !sampler || path === 'weights' || sampler.getInterpolation() === 'CUBICSPLINE') continue
      const output = sampler.getOutput()
      const rest = path === 'translation' ? node.getTranslation() : path === 'scale' ? node.getScale() : node.getRotation()
      let far = 0
      for (let i = 0; i < output.getCount(); i++) far = Math.max(far, away(path, output, i, rest, scratch))
      if (far <= still[path]) {
        channel.dispose()
        dropped++
      } else if (path === 'translation' && sampler.getInterpolation() === 'LINEAR') {
        const kept = worthKeeping(sampler.getInput(), output, still.translation)
        thinned += output.getCount() - kept.length
        if (kept.length < output.getCount()) thin(doc, sampler, kept)
      } else if (path === 'rotation') {
        pack(doc, sampler)
      }
    }
    for (const sampler of clip.listSamplers()) if (sampler.listParents().every((parent) => parent === clip)) sampler.dispose()
  }
  return { dropped, thinned }
}
