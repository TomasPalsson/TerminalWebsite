# The world behind the door

Iceland at night. `World.tsx` is loaded when somebody gets up to walk and drawn instead of the room once they go out.
Coordinates are metres and shared with the room: the cabin stands round the origin, its window looks north (−z) over
the fjord, its door opens south (+z). y is up.

## Adding something

One file in `places/`, exporting a component without props, plus one line in `places/index.ts`.

| For | Use |
|---|---|
| Where it goes | `PLACES.<id>` and `groundAt(x, z)`, `levelOf(id)`, `slopeAt` from `terrain.ts`. The ground is level to about `r * 0.8` around a place |
| Shape | `mergeParts`, `box`, `rod`, `lathe`, `tube`, `loft` from `../../room/geometry`, `solid()` from `../../room/Solid`: many parts, one draw call. Distance fields: `skin()` from `../../room/cat/surfaceNets` |
| Repeats | `InstancedMesh` |
| Light | `useLamp(constant)` from `lamps.ts`, plus something emissive to mark the spot and `Glow` (`../../room/Glow`) for the pool it throws. Never a real light: there are three, lent to the nearest lamps |
| Time | `worldUniforms.uTime` in shaders. Make `ShaderMaterial`s with `new` in a `useMemo` and hand over the shared uniform objects; as JSX they are copied and stop updating |
| Blocking the way | `useSolids(constantList)`; something to stand on: `useDecks(constantList)` |
| Doing something | `<Touchable touch={...} at={...}>` from `../../touch/Touchable`: hover label, `act`, `fx`, `motion`, `loose`. Reach is 3 m |
| Sitting | `sitDown(x, y, z)` from `seat.ts` with the height of the eyes |
| Sound | a key of `SOUNDS` in `src/utils/roomFx.ts`, or `liveContext()`/`tone()` from `src/utils/audio.ts`. Check `sceneStore.getState().sound`. A real recording, when there is one: `playRecording(key, { gain, rate, pan, out })` from `src/utils/recordings.ts` answers false until its file has been fetched, so make the sound from noise then, as before; say where it is heard in `earshot.ts` so it is fetched in time (keys and sources: `scripts/sounds.mjs`; `scripts/recheck/loudness.mjs` weighs made against recorded) |

Budget for one place: 8 draw calls, 60k triangles, 1 ms a frame, no downloads. Nothing allocates every frame.
Snow lies on everything that faces up: `#dfe9f5`, roughness 0.85. Woods and stone are dark; it is the lamps and the sky
that give colour. Scale: eyes are 1.62 m above the ground.

## What an animal costs, and who pays

An animal with bones costs the processor (clips blended, bones placed, legs planted) and the graphics card (skinned
and drawn, twice where the moon throws shadows). Both follow what is seen and what the device affords:

- **Culled.** `Actor` gives every skinned mesh a fixed ball round the animal as it stands, with room to move (`ROOM`
  in `creatures/actor.ts`), and leaves frustum culling on. Shader animals carry a ball too: fox (`foxDress.ts`), seals
  (`sealsShape.ts`), ptarmigans and eiders (one ball round the flock, moved with it). `recheck/herd.mjs` says `loose`
  when a posed animal sticks out of its ball.
- **Posed when seen.** One `Watch` an animal (`creatures/sight.ts`), asked once a frame with `viewFrom(camera)`: it
  answers the seconds to pose with. None while the animal is out of the picture (17 degrees and a metre to spare, and
  the length of its shadow where there are shadows): then the place only moves the root, so the animal is culled, and
  found again, in the right spot. On the frame it comes back it gets the time it is owed (at most a second, so every
  fade has finished) and whatever keeps its feet is told to forget where they stood (`Planting.forget`). Minds are
  stepped every frame regardless. Nearer than 5 m it is always posed.
- **Posed less often far off** (`poseEvery` in `creatures/thrift.ts`): every frame to 30 m, 30 times a second to 60 m,
  20 to 100 m, 12 beyond. On `low` and `minimal` half those rates, and 30 a second from 15 m already.
- **Shadows** only within 36 m (the moon's shadow square ends there), only while the animal or its shadow can be in
  the picture, and none on `low` and `minimal`, where the moon throws none.
- **Thinned** on `low` / `minimal` (`thinned`): sheep 8 to 6 / 4, reindeer 6 to 4 / 3, ptarmigans 5 to 4 / 3, puffins 9 to 6 / 5 (never half a pair), eiders
  6 to 4 / 3, swans 3 to 2 / 2. The first of each list stay; the rest are hidden, not unbuilt, so a tier that steps down costs nothing.
  Animals that are touched, play a game or carry a light (horses, dog, cat, fox, ravens, owl, gulls, seals, whale) are
  never thinned.
- A new animal: build it on `Actor`, make a `Watch` of its root once it is scaled and dressed, and in its frame do
  `const due = watch.take(view, dt); if (due > 0) pose(due) else if (!watch.seen) moveRootOnly()`.
- Counting it: `node scripts/recheck/herd.mjs high low minimal` (no build needed), and `strip.mjs ... see=1` for
  what a turn of the head or a walk towards the animal looks like.

## What the scenery costs

Things that stand still pay by distance too, and the high tier up close is the measure: nothing below changes what
is seen from where it matters.

- **The wood** (`places/woodLod.ts`). Every tree has four shapes: in full, lighter (a third of the triangles: fewer,
  broader boughs), lightest (an eighth) and sparsest (a twelfth). `REACH` says per tier where one hands over to the
  next (high 38 and 56 m, minimal 18, 34 and 58 m: only `minimal` ever draws the sparsest) and over how many metres. `Thinning.step` deals the trees out again when the walker has gone a
  metre (`Stand.deal`: a count and a list of matrices per mesh, nothing allocated), and the hand-over is a dither in
  the shader (`FADE` in `woodShader.ts`): through the band the one tree thins out as the other fills in, so nothing
  pops. Every level keeps a mesh per piece of land so that what is behind the walker is culled; from the lightest on
  the two halves of the wood share one (`standOf`), since nobody that far off stands between them. Snow knocked off a
  tree is kept per tree (`Loads`) and carried to whichever level draws it. Stumps and prints are let go past `small`.
  Rocks are a mesh per 44 m square.
- **Cairns** are a mesh each: the stones are hidden past 62 m (40 on `low` / `minimal`), the flame and its glow are
  what is seen from further and stay. They thin out pixel by pixel over the ten metres before (`CAIRN_FADE`).
- **The ice cave**: the vault, the ice and the columns have true bounds and are culled; from further than 46 m (26)
  the floor's stones are hidden and the snow caps are the light ones.
- **The land** (`landTiles.ts`, `Land.tsx`) is 48 tiles of 36 m (the 16 that lie wholly under the sea are not made).
  Past 28 m a tile is drawn from a lighter set of triangles over the same corners, which leaves a corner out only
  where that moves the surface less than 2 cm; past 60 m four tiles are one draw call. The mountains are too rough
  to lose anything this way: what it saves is the flat land and the draw calls.
- **Ground cover** (`heath.ts`, `groundCoverSpots.ts`, `groundCoverRing.ts`, `GroundCover.tsx`). `heath()` works out
  once where the wind keeps the snow thin (slopes that face it, crests; never a yard, the wood or the rim), as a
  256 x 256 map that the land's shader reads as `uHeath` to paint frozen heath there (ling, moss, straw, lichened
  stones; flat colour and no lookups under `uThrift`), and that `coverSpots()` reads to stand frosted tufts and dry
  stalks in it, with lyme grass along the shore and grass in the lee of the wood's rocks and along the fold. Only
  those round the walker are drawn: `Ring.step` copies the nearest into two instanced meshes when the walker has
  gone a metre (nothing allocated), and the shader grows each out of the ground over the ring's last metres, so
  nothing pops. `COVER` is the tier rule: high 30 m and at most 420 tufts + 60 stalks (24k triangles, 2 draw
  calls), medium 26 m and 300 + 44, low 20 m and 170 + 24 of 55% of the spots, minimal 11 m and 40 tufts of 30%
  (1.9k triangles). Where the grass is thicker than that the ring draws in rather than leave gaps.
- **The elf rock** from further than 60 m: a skin of 0.14 m cells instead of 0.09, no frost, and of the village only
  what is bigger than two pixels (`cornersOfSize`: the parts are sorted by size, so it is a draw range).
- **The cabin** is two views of the same buffers, the front and the rest (`cabinSides.ts`), each drawn only if its
  box is in the picture: from the door the house is at the walker's back, and no ball round it could tell.
- **Shadows** (`shade.ts`). `useNearShadow(x, z, reach, tall)` lets a place cast only while it is near enough for
  its shadow to be seen: within the moon's square (36 m), and for low things within 12 m plus 8 m per metre they
  stand tall. A low thing's shadow thins out over its last 7 m (`thinningShadow`, a depth material with holes in
  it; `useNearShadow` gives it to any plain mesh that is told how tall it is). `bySize(merged, parts, least)` splits what was merged from parts into what casts and what is too small
  to (under 0.4 m: mugs, nails, pebbles, rope), as two views of the same buffers.
- A new place: cull it (give instanced meshes a bounding sphere after placing them), keep trifles out of the shadow
  pass with `bySize`, and cast through `useNearShadow`.
- Counting it: `DETAIL=1 node scripts/recheck/herd.mjs high low minimal` lists triangles per place, drawn and in the
  shadow pass, from the door, the farm, the wood and the shore.

## How it fits together

`terrain.ts` one height function that everything asks · `colliders.ts` solids, decks, the water's edge · `arena.ts` and
`stride.ts` walking · `sky.ts` the sky as a GLSL function, used by the dome and mirrored by the sea · `Atmosphere.tsx`
aurora, sea, snowfall, light · `place.ts` going through the door in the dark · `lamps.ts` lending lights out.

## Before the door opens

From the moment somebody gets up to walk, `Backstage.tsx` keeps a world built behind the door, asleep: React draws it
up one piece at a time in idle moments (`staging.ts`; the pieces are land-sea-sky, what lies about, then each place),
no effect runs and no frame is taken, and each finished piece has its shaders compiled (`warmUp.ts`). Going out only
wakes it. So for a place:

- What is built while drawing (`useMemo`) is built indoors, once per visit. Keep building there, not in effects.
- Effects, `useFrame` and refs start at the door, not when the place is drawn up. Do nothing with an outside effect
  (sound, colliders, the store) while drawing.
- Coming home takes the world down for good and starts the next one from nothing, so cleaning up stays final.
- When it is taken down, `strike.ts` frees every shape, picture, skeleton and instanced mesh still standing on the
  stage (React Three Fiber only frees what was written as an element; a `geometry={...}` prop or a `<primitive>` it
  leaves on the graphics card). Downloads marked with `keep()` stay for the next visit, and materials keep their
  shaders. A place frees by itself only what it holds off the stage: render targets, spares not in the scene.
- Each place has its own `Suspense`: one that waits for a download holds nobody else up, and one that comes after the
  curtain has risen is compiled by itself and then shown (`Latecomer` in `World.tsx`).
- The curtain waits for the world's code and the seven scans of `scans.ts`, and for nothing else: no model, no recording.

## What is downloaded, and when

- **Addresses carry a version.** The site serves glb, mp3 and webp as unchanging for a year, so every baked file is
  asked for as `name?v=<ten letters of its SHA-256>`: `versioned(path)` from `src/utils/assetVersions.ts`, table in
  `src/utils/assetVersionTable.ts`, written by `node scripts/asset-versions.mjs` (run by `npm run build` and at the end
  of every bake script). Covered: `/models/world/*.glb`, `/audio/world/*.mp3`, both folders' credits (`*.json`),
  `/textures/scan-*.webp` and the music `/audio/uti.mp3`. A new kind of file is added to `VERSIONED` in that script and
  asked for through `versioned()`. `assetVersions.test.ts` fails while the table is behind the files.
- **Models** (`creatures/models.ts`) come in the order of `CREATURES`: the twelve seen from the cabin door together,
  then the rest four at a time, what lives far off last (`creatures/line.ts`). `useCreature` waits for its model's
  turn, then for the model; a place appears when all its models have come, so keep one place's models side by side
  in the list, and put a new model where it is first seen from (and count it in `AT_THE_DOOR` if that is the door).
- **Recordings**: wind, sea, gusts and footsteps on arrival (`worldAudio.ts`). Every other one is listed in
  `earshot.ts` with the spots it is heard from, and fetched when the walker comes within reach of one; `playRecording`
  is unchanged and still answers false (make the sound yourself) until the file is there, and asks for it if nobody has.
  A new recording must be added to `HEARD_FROM` or `AT_ONCE` there: the types insist.

This needs React's `Activity`, which the React inside Next has and the one the tests run on has not; without it the
world is built at the door, a piece at a time.

## Sights that are not places

The turf church, the puffin cliff and the fishing boat are on stage like everything else (`places/index.ts`) but are
not in `PLACES`: there are twelve places and twelve lights to find, one each, and that stays so. `sights.ts` lists
them for the map, which names them smaller than the places.

- **Turf church** (`places/Church.tsx`, `church*.ts`), on the knoll west of the cabin. Built in code: one draw call
  for all that stands still, one for the bell. Sod walls faced in herringbone (`churchSods.ts`), the yard wall laid
  in courses of slabs (`churchWall.ts`). `inChurchyard(x, z)` is what an animal that roams asks to stay out. The bell tolls when its rope is pulled and once when the hour turns
  on the visitor's own clock (the world has none: its night does not move).
- **Puffin cliff** (`places/Puffins.tsx`, `puffins*.ts`), on the east shore. Jointed, leaning basalt columns (`puffinsColumns.ts`) on a honeycomb, one draw
  call; the birds are one scanned mount drawn nine times and bent in the vertex shader, as the ptarmigans are, with
  wings of their own shape beaten by the ptarmigans' wing material. Puffins winter far out at sea and are not on any Icelandic cliff in
  December. This world has elves; it can have puffins.
- **Fishing boat** (`places/FishingBoat.tsx`, `fishingBoat*.ts`), at anchor east of the pier. The sea is a flat
  plane whose waves are only shaded, so the boat rides a swell of its own (`fishingBoatSwell.ts`) that keeps time
  with the shader's. Her lights are not lamps (`useLamp`): the water mirrors only the first four lamps it is given,
  and those belong to the pier and the lighthouse. She paints her own glow and its road on the water.
- **Whooper swans** (`places/Swans.tsx`, `swans*.ts`), on the north-east lobe of the lake's ice. One scanned mount
  (97 kB) drawn three times: a pair and their grey young. The scan has no bones, so `swansRig.ts` gives it eight when
  it arrives (body, four up the neck, head, two legs) and ties every point of the skin to two of them by where it
  lies along the neck's middle line; `swansPose.ts` stands the bones (tucked asleep, at ease, calling, preening,
  walking) and `swansMind.ts` decides which. Each is a skinned mesh with a `Watch`; the young one is left out on
  `low` and `minimal`.
- **Eagle's rock** (`places/Eagle.tsx`, `eagle*.ts`), a stack in the fjord west of the seals. A scanned mount of a
  white-tailed eagle (201 kB), one draw call, its head turned by the shader as the perched owl's is; the rock is a
  height field coloured as the seals' skerry is, one more. It is out of reach on purpose: the scan cannot fly.
