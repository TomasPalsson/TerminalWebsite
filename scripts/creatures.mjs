/**
 * The animals fetched for the world outside, and how each is made to fit. Read by bake-creatures.mjs.
 *
 * uid       Sketchfab id
 * length    metres from nose to tail after baking (or `height`, metres from feet to the top)
 * turn      radians about y to make the nose point to +z
 * swims     centre it on y = 0 instead of standing it on the ground
 * shift     metres to move it after that
 * keep      only meshes or nodes whose name matches stay
 * clips     only clips whose name matches stay
 * keepShare share of the triangles kept (1 = all); error: how far the simplifier may stray, as a share of the size
 * texture   longest side of the textures in pixels; dropMaps: which maps to leave behind
 */
const CC_BY = 'CC BY 4.0'

export const CREATURES = {
  whale: {
    uid: 'da07e3ff73914ff28d2b8cf9da794036',
    title: 'Game-ready Humpback Whale',
    author: 'Allie2k',
    licence: CC_BY,
    length: 14,
    swims: true,
    // The nose where the whale's own clockwork expects it
    shift: [0, 0, -0.4],
    texture: 1024,
  },
}
