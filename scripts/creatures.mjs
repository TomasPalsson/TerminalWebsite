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
import { grouseOffItsStump, owlOffItsStump } from './creatures-birds.mjs'
import { eiderOffItsTray } from './creatures-eider.mjs'
import { oneDraftHorse } from './creatures-horse.mjs'
import { puffinOffItsRock } from './creatures-puffin.mjs'
import { reindeerInTheLight } from './creatures-reindeer.mjs'
import { swanOffItsPlinth } from './creatures-swan.mjs'

const CC_BY = 'CC BY 4.0'
/** The puffin's mount and the boat as they come, turned until beak and bow lie along +z */
const PUFFIN_TURN = 0.6
const BOAT_TURN = 0
/** The eagle's mount as it comes, turned until its breast faces +z */
const EAGLE_TURN = 0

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
    // A film rig: 120 joints with a track each in every clip, most of them never leaving rest
    slack: 1e-3,
    packing: 'high',
    keepShare: 0.4,
    texture: 768,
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
    uid: 'dd79fddb754f47caa3145e7d184e3e58',
    title: 'Seagull',
    author: 'MangyMedusa',
    licence: CC_BY,
    // A grown herring gull, as the ones in the air are: about this tall from its webs to its crown
    height: 0.42,
    // Its feet, not the middle of its length, go where it is stood
    shift: [0, 0, -0.05],
    keepShare: 0.5,
    error: 0.004,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
    texture: 512,
  },
  ptarmigan: {
    uid: 'e0f2d244cdd74403a9a1796eb9951981',
    title: 'Ruffed Grouse',
    author: 'cmp_innovation_studio (Carnegie Museum of Natural History)',
    licence: CC_BY,
    note: 'a ruffed grouse standing in for its cousin the rock ptarmigan: turned white, with a black tail and eye stripe, here',
    // A museum mount, scanned. A rjúpa is about this tall from its toes to its crown when it stands up to look
    height: 0.3,
    // The mount stands askew on its stump: turned until tail, back and beak lie along z
    turn: -Math.PI / 2 - 0.42,
    prepare: grouseOffItsStump,
    keepShare: 0.2,
    error: 0.01,
    texture: 512,
  },
  cat: {
    uid: 'e623a618ca344a8393d7ba4d63ec23cf',
    title: 'Bicolor Cat',
    author: 'kenchoo',
    licence: CC_BY,
    note: 'rebuilt and rigged from "3d modelling my cat: Fripouille" by guillaume bolis, CC BY 4.0',
    // Paws to ear tips: a farm cat stands about 25 cm at the shoulder. Its one clip is a quiet stand with a swaying tail
    height: 0.34,
    tolerance: 2e-3,
    texture: 512,
    normalTexture: 256,
  },
  eider: {
    uid: '439f390151ee46638d3933af8013449f',
    title: 'King Eider',
    author: 'cmp_innovation_studio (Carnegie Museum of Natural History)',
    licence: CC_BY,
    note: 'named a king eider on its page, the mount is a common eider drake; its tray and legs are cut away, and the hens are the same bird coloured brown here',
    // A museum mount, scanned. An æðarbliki is about this long from bill to tail
    length: 0.62,
    prepare: eiderOffItsTray,
    // Cut off under the belly, and set this deep: y = 0 is where the water comes to
    shift: [0, -0.07, 0],
    keepShare: 0.3,
    error: 0.01,
    texture: 512,
  },
  reindeer: {
    uid: 'd0a1d64d2ecc40ec8930731fc3a3e830',
    title: 'Low Poly: Reindeer - Anim Test',
    author: 'best3deu',
    licence: CC_BY,
    note: 'rigged by Bibi Kjartans, as its page says; paler winter coats, antlers of several sizes and the gaits are given it here',
    // Nose to tail: a grown hreindýr stands about a metre at the shoulder. Its one long take is the animal standing at ease
    length: 1.8,
    prepare: reindeerInTheLight,
    tolerance: 2e-3,
    texture: 512,
  },
  rowboat: {
    uid: 'a9ce4ca0cac14f448c72bb94ad193437',
    title: 'Old Boat',
    author: 'donnichols',
    licence: CC_BY,
    // The pier's rowing boat, oars shipped: stem to transom
    length: 3.7,
    // It comes with tangents and two spare unwrappings, which weigh more than its pictures
    prepare: (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).forEach((p) => ['TANGENT', 'TEXCOORD_1', 'TEXCOORD_2'].forEach((name) => p.setAttribute(name, null))),
    texture: 1024,
    normalTexture: 512,
  },
  puffin: {
    uid: '00c3f6de0c5b494bbf2885ff99ee6b96',
    title: 'Atlantic Puffin - Low poly',
    author: 'troelsbp',
    licence: CC_BY,
    note: 'a scan of a mounted bird; its rock is cut away, its two pictures are laid side by side, and it is given wings to fly with here',
    // A lundi stands about this tall from its webs to its crown
    height: 0.2,
    turn: PUFFIN_TURN,
    prepare: puffinOffItsRock,
    keepShare: 0.62,
    error: 0.004,
    texture: 1024,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
  },
  fishingBoat: {
    uid: 'f791868a8b5f4996a49a3c8cd99336f6',
    title: 'Fishing Ship game-ready asset',
    author: 'crazyyuan (Dominik Biały)',
    licence: CC_BY,
    note: 'given a mast, a riding light, nets, floats and snow here',
    // A small inshore boat with a wheelhouse, stem to stern
    length: 7.6,
    turn: BOAT_TURN,
    // A stray square of light stays behind, and the varnish layers, which bring two more pictures each
    keep: /Boat_Interior|Fishing_Ship/,
    prepare: (doc) => doc.getRoot().listMaterials().forEach((m) => m.listExtensions().forEach((e) => e.dispose())),
    keepShare: 0.5,
    error: 0.001,
    texture: 768,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
  },
  swan: {
    uid: 'b856c4f123694de3814645223fa3147a',
    title: 'Малый лебедь | Small swan',
    author: 'darwinmuseum.ru (State Darwin Museum, scanned by A. I. Akhtamzyan)',
    licence: CC_BY,
    note: 'a scan of a mounted Bewick\'s swan standing in for its cousin the whooper; its plinth is cut away, its bill is turned yellow, and it is given a neck and legs that bend here',
    // An álft is about this long from bill to tail with its neck drawn in as the mount has it
    length: 1.3,
    // The mount looks down -x, and stands askew on its plinth: turned until tail, back and breast lie along z
    turn: Math.PI / 2 + 0.27,
    prepare: swanOffItsPlinth,
    keepShare: 0.06,
    error: 0.004,
    texture: 512,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
  },
  eagle: {
    uid: 'b3dca99f978149e6a902397cdb30867e',
    title: 'White-tailed eagle, Merikotka',
    author: 'NampaWorks',
    licence: CC_BY,
    note: 'a scan of a mounted bird on its branch; its head is made to turn here',
    // A haförn on its perch, wings half open: from the lowest feather to its crown
    height: 1.05,
    turn: EAGLE_TURN,
    // The scan lights itself with its own picture: left to the moon instead
    prepare: (doc) => doc.getRoot().listMaterials().forEach((m) => m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0])),
    keepShare: 0.2,
    error: 0.007,
    texture: 512,
    dropMaps: ['occlusion', 'metallicRoughness', 'normal'],
  },
}
