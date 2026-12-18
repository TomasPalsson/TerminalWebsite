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
  6 to 4 / 3. The first of each list stay; the rest are hidden, not unbuilt, so a tier that steps down costs nothing.
  Animals that are touched, play a game or carry a light (horses, dog, cat, fox, ravens, owl, gulls, seals, whale) are
  never thinned.
- A new animal: build it on `Actor`, make a `Watch` of its root once it is scaled and dressed, and in its frame do
  `const due = watch.take(view, dt); if (due > 0) pose(due) else if (!watch.seen) moveRootOnly()`.
- Counting it: `node scripts/recheck/herd.mjs high low minimal` (no build needed), and `strip.mjs ... see=1` for
  what a turn of the head or a walk towards the animal looks like.

## What the scenery costs

Things that stand still pay by distance too, and the high tier up close is the measure: nothing below changes what
is seen from where it matters.

- **The wood** (`places/woodLod.ts`). Every tree has three shapes: in full, lighter (a third of the triangles: fewer,
  broader boughs) and lightest (an eighth). `REACH` says per tier where one hands over to the next (high 38 and 56 m,
  minimal 18 and 34 m) and over how many metres. `Thinning.step` deals the trees out again when the walker has gone a
  metre (`Stand.deal`: a count and a list of matrices per mesh, nothing allocated), and the hand-over is a dither in
  the shader (`FADE` in `woodShader.ts`): through the band the one tree thins out as the other fills in, so nothing
  pops. Every level keeps a mesh per piece of land so that what is behind the walker is culled. Snow knocked off a
  tree is kept per tree (`Loads`) and carried to whichever level draws it. Stumps and prints are let go past `small`.
  Rocks are a mesh per 44 m square.
- **Cairns** are a mesh each: the stones are hidden past 62 m (40 on `low` / `minimal`), the flame and its glow are
  what is seen from further and stay.
- **The ice cave**: the vault, the ice and the columns have true bounds and are culled; from further than 46 m (26)
  the floor's stones are hidden and the snow caps are the light ones.
- **Shadows** (`shade.ts`). `useNearShadow(x, z, reach, tall)` lets a place cast only while it is near enough for
  its shadow to be seen: within the moon's square (36 m), and for low things within 12 m plus 8 m per metre they
  stand tall. `bySize(merged, parts, least)` splits what was merged from parts into what casts and what is too small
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
  for all that stands still, one for the bell. The bell tolls when its rope is pulled and once when the hour turns
  on the visitor's own clock (the world has none: its night does not move).
- **Puffin cliff** (`places/Puffins.tsx`, `puffins*.ts`), on the east shore. Basalt columns on a honeycomb, one draw
  call; the birds are one scanned mount drawn nine times and bent in the vertex shader, as the ptarmigans are, with
  the ptarmigans' wings made small and dark. Puffins winter far out at sea and are not on any Icelandic cliff in
  December. This world has elves; it can have puffins.
- **Fishing boat** (`places/FishingBoat.tsx`, `fishingBoat*.ts`), at anchor east of the pier. The sea is a flat
  plane whose waves are only shaded, so the boat rides a swell of its own (`fishingBoatSwell.ts`) that keeps time
  with the shader's. Her lights are not lamps (`useLamp`): the water mirrors only the first four lamps it is given,
  and those belong to the pier and the lighthouse. She paints her own glow and its road on the water.
