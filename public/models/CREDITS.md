Models and textures from [Poly Haven](https://polyhaven.com), released under CC0.

Baked by `scripts/bake-models.mjs`, which lists the source asset behind each file. The exceptions, compressed with
`gltf-transform optimize --compress meshopt --texture-compress webp`: desk_lamp_arm_01 and hanging_industrial_lamp.

Textures (`/textures`): herringbone_parquet (floor), smoked_walnut_veneer (walnut), concrete_wall_006 (concrete).
`/textures/scan-*.webp`: snow_02, dark_rock_02, rough_wood, pine_bark, reed_roof_04 (hay), grass_ground (turf) and
low_tide_rocks (shore, by Dimitrios Savva), packed by `scripts/bake-scans.mjs`.
`/textures/scan-needles.webp`: the twigs of fir_tree_01, laid out as boughs by `scripts/bake-foliage.mjs`.
`/models/world/rocks.glb` (rock_moss_set_01) and `/models/world/stump.glb` (tree_stump_01): baked by
`scripts/bake-nature.mjs`.
`/models/world/pier.glb`: the barrel of wooden_barrels_01, wooden_crate_01, lifebuoy, and the surfaces rusty_metal_04 and
wood_planks_grey, packed into two pictures by `scripts/bake-pier.mjs`.
`/models/world/camp.glb`: stone_fire_pit (Sebastian Platen), hatchet (Ulan Cabanilla, James Ray Cock) and the surface
burned_ground_01 (Rob Tuytel), packed into three pictures by `scripts/bake-camp.mjs`.
`/textures/mountains.webp` is our own: see `scripts/bake-mountains.html`.

Everything else in the room (computer, keyboard, hi-fi, server rack, curtains, rug, hanging plants and so on) is built
in code under `src/components/terminal/room`.

## The world outside

Baked by `scripts/bake-creatures.mjs` from Sketchfab; simplified, resized and recompressed, some posed or coloured anew.

- `world/whale.glb`: "Game-ready Humpback Whale" by Allie2k, CC BY 4.0, https://sketchfab.com/3d-models/da07e3ff73914ff28d2b8cf9da794036
- `world/seal.glb`: "Aniamted Seal" by igor-lir, CC BY 4.0, https://sketchfab.com/3d-models/28d9c15e455b4bbca3843ca1a3629b76
- `world/horse.glb`: "Draft Horse Walk" by Bazsi1986, CC BY 4.0, https://sketchfab.com/3d-models/0541f4f11cb44383bf32b906aac5288e
- `world/sheep.glb`: "Sheep" by kenchoo, CC BY 4.0, https://sketchfab.com/3d-models/08b05ae799d947f1a68c49b2d661eb53 (built on "Nz Inbred Sheep" by MightyGangsta13, CC BY 4.0)
- `world/dog.glb`: "Animated Dog, Shiba Inu" by quander, CC BY 4.0, https://sketchfab.com/3d-models/9abfce885a834399b2c3ccaed51cd474
- `world/fox.glb`: "Arctic Fox" by raven-woods, CC BY 4.0, https://sketchfab.com/3d-models/cce2ce1d572f465f8307e1f0de5aefea (AI-generated with Meshy, as its page says; given a skeleton, a straight tail, eyes and a coat of fur here)
- `world/owl.glb`: "Snowy Owl" by cmp_innovation_studio (Carnegie Museum of Natural History), CC BY 4.0, https://sketchfab.com/3d-models/e63aacf6b63a41f6bf9b302aad460835
- `world/owlFlying.glb`: "Day 20 - Snowy Owl" by LillyanneTr, CC BY 4.0, https://sketchfab.com/3d-models/745c105544784b9a80bbec49cccd1580
- `world/raven.glb`: "Crow" by alexanders823, CC BY 4.0, https://sketchfab.com/3d-models/d5a9b0df4da3493688b63ce42c8a83e2
- `world/gull.glb`: "Seagull" by Dayvable, CC BY 4.0, https://sketchfab.com/3d-models/dc42ffc81c86480e9e7f7752fa134174
- `world/gullStanding.glb`: "Seagull" by MangyMedusa, CC BY 4.0, https://sketchfab.com/3d-models/dd79fddb754f47caa3145e7d184e3e58
- `world/ptarmigan.glb`: "Ruffed Grouse" by cmp_innovation_studio (Carnegie Museum of Natural History), CC BY 4.0, https://sketchfab.com/3d-models/e0f2d244cdd74403a9a1796eb9951981 (a ruffed grouse standing in for its cousin the rock ptarmigan: turned white, with a black tail and eye stripe, here)
- `world/cat.glb`: "Bicolor Cat" by kenchoo, CC BY 4.0, https://sketchfab.com/3d-models/e623a618ca344a8393d7ba4d63ec23cf (rebuilt and rigged from "3d modelling my cat: Fripouille" by guillaume bolis, CC BY 4.0)
- `world/eider.glb`: "King Eider" by cmp_innovation_studio (Carnegie Museum of Natural History), CC BY 4.0, https://sketchfab.com/3d-models/439f390151ee46638d3933af8013449f (named a king eider on its page, the mount is a common eider drake; its tray and legs are cut away, and the hens are the same bird coloured brown here)
- `world/reindeer.glb`: "Low Poly: Reindeer - Anim Test" by best3deu, CC BY 4.0, https://sketchfab.com/3d-models/d0a1d64d2ecc40ec8930731fc3a3e830 (rigged by Bibi Kjartans, as its page says; paler winter coats, antlers of several sizes and the gaits are given it here)
- `world/rowboat.glb`: "Old Boat" by donnichols, CC BY 4.0, https://sketchfab.com/3d-models/a9ce4ca0cac14f448c72bb94ad193437
- `world/puffin.glb`: "Atlantic Puffin - Low poly" by troelsbp, CC BY 4.0, https://sketchfab.com/3d-models/00c3f6de0c5b494bbf2885ff99ee6b96 (a scan of a mounted bird; its rock is cut away, its two pictures are laid side by side, and it is given wings to fly with here)
- `world/fishingBoat.glb`: "Fishing Ship game-ready asset" by crazyyuan (Dominik Biały), CC BY 4.0, https://sketchfab.com/3d-models/f791868a8b5f4996a49a3c8cd99336f6 (given a mast, a riding light, nets, floats and snow here)
- `world/swan.glb`: "Малый лебедь | Small swan" by darwinmuseum.ru (State Darwin Museum, scanned by A. I. Akhtamzyan), CC BY 4.0, https://sketchfab.com/3d-models/b856c4f123694de3814645223fa3147a (a scan of a mounted Bewick's swan standing in for its cousin the whooper; its plinth is cut away, its bill is turned yellow, and it is given a neck and legs that bend here)
- `world/eagle.glb`: "White-tailed eagle, Merikotka" by NampaWorks, CC BY 4.0, https://sketchfab.com/3d-models/b3dca99f978149e6a902397cdb30867e (a scan of a mounted bird on its branch; its head is made to turn here)
