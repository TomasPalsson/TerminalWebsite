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
 * still     drop its clips and morph targets: it is posed in the world instead
 * keepShare share of the triangles kept (1 = all); error: how far the simplifier may stray, as a share of the size
 * texture   longest side of the textures in pixels; dropMaps: which maps to leave behind
 * prepare   a function given the document before anything else is done to it, for surgery only one model needs
 * normalTexture  longest side of the normal map alone, when it may be smaller than the rest
 * measure   'bones' to size it by its skeleton's joints, for skinned meshes whose own bounds mean nothing
 * tolerance how far a resampled clip may stray from the original (default 1e-4); larger makes smaller files
 */
import { gullOffItsPlate, owlOffItsStump } from './creatures-birds.mjs'
import { oneDraftHorse } from './creatures-horse.mjs'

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
  seal: {
    uid: '28d9c15e455b4bbca3843ca1a3629b76',
    title: 'Aniamted Seal',
    author: 'igor-lir',
    licence: CC_BY,
    length: 1.6,
    turn: -Math.PI / 2,
    still: true,
    keepShare: 0.5,
    texture: 512,
  },
  horse: {
    uid: '0541f4f11cb44383bf32b906aac5288e',
    title: 'Draft Horse Walk',
    author: 'Bazsi1986',
    licence: CC_BY,
    height: 1.62,
    // The harness and the cart shafts stay behind
    keep: /pacik|szemgolyo/,
    prepare: oneDraftHorse,
    texture: 1024,
  },
  sheep: {
    uid: '08b05ae799d947f1a68c49b2d661eb53',
    title: 'Sheep',
    author: 'kenchoo',
    licence: CC_BY,
    note: 'built on "Nz Inbred Sheep" by MightyGangsta13, CC BY 4.0',
    length: 1.2,
    // Its one clip is a quiet idle; the flock moves the bones itself, so no clip is kept (the morph targets are)
    clips: /^$/,
    texture: 1024,
    normalTexture: 512,
    quality: 78,
  },
  dog: {
    uid: '9abfce885a834399b2c3ccaed51cd474',
    title: 'Animated Dog, Shiba Inu',
    author: 'quander',
    licence: CC_BY,
    // A shiba is a spitz, as the Icelandic sheepdog is: prick ears, curled tail, and about this tall at the ear tips
    height: 0.62,
    measure: 'bones',
    tolerance: 6e-3,
    keepShare: 0.4,
    texture: 1024,
  },
  fox: {
    uid: 'cce2ce1d572f465f8307e1f0de5aefea',
    title: 'Arctic Fox',
    author: 'raven-woods',
    licence: CC_BY,
    note: 'AI-generated with Meshy, as its page says; given a skeleton, a straight tail, eyes and a coat of fur here',
    // Feet to ear tips: a melrakki stands about 30 cm at the shoulder
    height: 0.4,
    still: true,
    keepShare: 0.5,
    texture: 1024,
  },
  owl: {
    uid: 'e63aacf6b63a41f6bf9b302aad460835',
    title: 'Snowy Owl',
    author: 'cmp_innovation_studio (Carnegie Museum of Natural History)',
    licence: CC_BY,
    // A museum mount, scanned: the bird as it sits. A snæugla is about this tall from toes to crown
    height: 0.56,
    prepare: owlOffItsStump,
    // Its toes on y = 0; the tail hangs below whatever it sits on
    shift: [0, -0.13, 0],
    keepShare: 0.2,
    error: 0.01,
    texture: 512,
  },
  owlFlying: {
    uid: '745c105544784b9a80bbec49cccd1580',
    title: 'Day 20 - Snowy Owl',
    author: 'LillyanneTr',
    licence: CC_BY,
    // The same bird on the wing: its one clip is a wingbeat
    length: 0.6,
    tolerance: 2e-3,
    texture: 512,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
  },
  raven: {
    uid: 'd5a9b0df4da3493688b63ce42c8a83e2',
    title: 'Crow',
    author: 'alexanders823',
    licence: CC_BY,
    // A crow drawn at a raven's size: one long take in which it stands, pecks, takes off, flies and lands
    // Beak to the root of the tail, by its joints; with its tail feathers it comes to 61 cm
    length: 0.5,
    measure: 'bones',
    // Its feet either side of the origin
    shift: [-0.06, 0, 0],
    tolerance: 3e-3,
    texture: 512,
    normalTexture: 256,
  },
  gull: {
    uid: 'dc42ffc81c86480e9e7f7752fa134174',
    title: 'Seagull',
    author: 'Dayvable',
    licence: CC_BY,
    length: 0.6,
    turn: Math.PI / 2,
    tolerance: 2e-3,
    texture: 512,
  },
  gullStanding: {
    uid: 'cb1b6006dbb64f5ba321abf27e0f97f9',
    title: 'Herring Gull',
    author: 'cmp_innovation_studio (Carnegie Museum of Natural History)',
    licence: CC_BY,
    height: 0.42,
    turn: -Math.PI / 2,
    prepare: gullOffItsPlate,
    keepShare: 0.1,
    error: 0.01,
    texture: 512,
  },
}
