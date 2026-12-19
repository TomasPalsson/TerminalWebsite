Models and textures from [Poly Haven](https://polyhaven.com), released under CC0.

Baked by `scripts/bake-models.mjs`, which lists the source asset behind each file. The exceptions, compressed with
`gltf-transform optimize --compress meshopt --texture-compress webp`: desk_lamp_arm_01 and hanging_industrial_lamp.

Textures (`/textures`): herringbone_parquet (floor), smoked_walnut_veneer (walnut), concrete_wall_006 (concrete).
`/textures/scan-*.webp`: snow_02, dark_rock_02, rough_wood and pine_bark, packed by `scripts/bake-scans.mjs`.
`/textures/mountains.webp` is our own: see `scripts/bake-mountains.html`.

Everything else in the room (computer, keyboard, hi-fi, server rack, curtains, rug, hanging plants and so on) is built
in code under `src/components/terminal/room`.

## CC-BY (credit shown on the page by the `credits` terminal command)

- `whale.glb`: "Game-ready Humpback Whale" by Allie2k, CC-BY 4.0,
  https://sketchfab.com/3d-models/da07e3ff73914ff28d2b8cf9da794036 (the 2k .glb), baked by `scripts/bake-whale.mjs`.
- `crystals.glb`: "CrystalPack" by Vergil190202, CC-BY 4.0,
  https://sketchfab.com/3d-models/25ff46fd33624c91b36307575b000891 (the 1k .glb), baked by `scripts/bake-crystals.mjs`.
