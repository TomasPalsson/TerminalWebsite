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
- **Cairns** are a mesh each for the stones, hidden past 62 m (40 on `low` / `minimal`); all the flames are one
  mesh and all their pools of light another, which are what is seen from further and stay (left out only when no
  lantern is in the picture). The stones thin out pixel by pixel over the ten metres before (`CAIRN_FADE`).
- **Nothing is drawn unseen for want of a bound**: breath (`horsesSteam.tsx`), the reindeer's prints, the campfire's
  flames, sparks and smoke, the whale and its spray and foam each carry a ball that holds wherever they can get to,
  and are culled by it. A reindeer's antlers are part of its skinned mesh (`crowned` in `reindeerAntlers.ts`).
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
- **The elf rock** from further than 60 m (30 m on `minimal`): a skin of 0.14 m cells instead of 0.09, no frost, and of the village only
  what is bigger than two pixels (`cornersOfSize`: the parts are sorted by size, so it is a draw range). Over the
  8 m before that both skins are drawn, each on its share of the pixels (`ROCK_SHARE`), so nothing jumps.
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

## The sky and the weather over a visit

All of it follows from the seconds since somebody stepped out (`skyLife.ts`; `skyStep.ts` writes it to the shared
uniforms once a frame, before anything else runs). A photograph or a test sets `skyClock.held` and gets that moment.

- **The aurora** lives through a substorm every 190 s (`substorm(t)`): a quiet arc low in the north that brightens and
  creeps south, a breakup twenty seconds after the door (rayed curtains fold, race overhead and run together into a
  corona, with the pink hem of an active curtain), then pulsating patches. `auroraShader.ts` draws it into the same
  panorama as before, at fewer noise a step. The storm of the twelve lights is a breakup that does not end.
- **Read it** as `worldUniforms.uActivity` (0.1 arc, 0.3 patches, 1 breakup). `uAuroraTint` already follows it.
- **The weather** turns every 285 s (`weatherAt(t)`): still clear air with diamond dust round the lamps and a plain
  ring round the moon; a veil of high cloud (stars dim, the moon wears a corona); wind; a snow shower that comes down
  the fjord as a wall of falling streaks, snows the walker in and passes. `worldUniforms.uWeather` carries it and
  `uWind` how hard it blows: 0.5 calm, 1 as it always was, over 2 in a gust. Trees, tufts, the cabin's smoke, the
  fire and the flakes multiply by it; a new thing that sways should too.
- **Crossing the sky** (`skyStreaks.ts`, `Streaks.tsx`): shooting stars from one radiant, a fireball every 140 s that
  leaves a train, a satellite that goes out in the earth's shadow. One draw call of at most nine strips; they are
  kept above 17 degrees because the far mountains are painted on the sky.
- **Tiers** (`SKY_TIER`): `minimal` has no streaks, no sheets of far snow and no diamond dust; `low` fewer of each.
  Under `uThrift` the veil is 2 noise a sky pixel instead of 4 and a sheet 1 instead of 2; on a clear night neither
  is worked out. No picture is read that was not read before, and nothing is downloaded.
- The moon does not move: its direction is baked into eight shaders and the shadow map would crawl.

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
- `leak.mjs` shows one step that is not a leak, on the trip after a light is first lit (+47 shapes, +30 pictures
  when measured): coming home with a light puts the walker down at another spot of the room, and the furniture seen
  from there for the first time is sent to the card then (the room is never taken down); and the kept downloads
  first seen from that light's spot (birds, the pier's planks, the eagle's and seals' pictures) stay as `keep()`
  says. Each new spot does it once; plain trips after it leave nothing (0 and 0).
- Each place has its own `Suspense`: one that waits for a download holds nobody else up, and one that comes after the
  curtain has risen is compiled by itself and then shown (`Latecomer` in `World.tsx`).
- The curtain waits for the world's code and the seven scans of `scans.ts`, and for nothing else: no model, no recording.

## What is downloaded, and when

- **Addresses carry a version.** The site serves glb, mp3 and webp as unchanging for a year, so every baked file is
  asked for as `name?v=<ten letters of its SHA-256>`: `versioned(path)` from `src/utils/assetVersions.ts`, table in
  `src/utils/assetVersionTable.ts`, written by `node scripts/asset-versions.mjs` (run by `npm run build` and at the end
  of every bake script, `bake-models.mjs` for the room's included). Covered: `/models/world/*.glb`,
  `/audio/world/*.mp3`, both folders' credits (`*.json`), the room's own models `/models/*.glb`, every texture
  `/textures/*.webp` (scans, the room's floor, walnut and concrete, and `mountains.webp`, which the room's window and
  the world's sky share through one address, `MOUNTAINS_URL` in `aurora.ts`) and both pieces of music
  (`/audio/uti.mp3` outdoors, the room's record `/audio/nordurljos.mp3`). A new kind of file is added to `VERSIONED`
  in that script and asked for through `versioned()`. `assetVersions.test.ts` fails while the table is behind the files.
- **The room's furniture waits while the walker is out** (`roomLoads.ts`, read by `Model` in `SceneModels.tsx`). Each
  of the room's 44 models suspends its Suspense until it has come, so they come one after another, not side by side;
  somebody who walked out early used to pull in the rest of them (about 2.6 MB, 20 files: desk props, the shelf behind
  the desk, the sofa corner) during their first one to two minutes outside, on the same wire as the world's models and
  recordings. Now a room model that has not begun by the time the walker steps out waits for them to come back in; one
  already on its way, or here, is never held back, so the room is as they left it. Measured on the built site
  (`recheck/arrivals.mjs`, Explore after 13 s, a minute outside): room files fetched while outdoors 2.6 MB before, none
  now until the walker turns back; then the 27 waiting files (3.15 MB) all came within 16 s here, while the walker stands at the door
  in the warm; the big pieces seen from the door (desk lamp, plant, sideboard, pendant, chair, television, shelves)
  come before anybody can reach the door.
- **Models** (`creatures/models.ts`) come in the order of `CREATURES`: the twelve seen from the cabin door together,
  then the rest four at a time, what lives far off last (`creatures/line.ts`). `useCreature` waits for its model's
  turn, then for the model; a place appears when all its models have come, so keep one place's models side by side
  in the list, and put a new model where it is first seen from (and count it in `AT_THE_DOOR` if that is the door).
- **Recordings**: wind, sea, gusts and footsteps on arrival (`worldAudio.ts`). Every other one is listed in
  `earshot.ts` with the spots it is heard from, and fetched when the walker comes within reach of one; `playRecording`
  is unchanged and still answers false (make the sound yourself) until the file is there, and asks for it if nobody has.
  A new recording must be added to `HEARD_FROM` or `AT_ONCE` there: the types insist.
- **Textures on the graphics card** (`recheck/leak.mjs`, `TEXLOG=1` names them with `texlog.mjs`): three.js sends a
  texture to the card the first time something wearing it is drawn, and both the room and the world stay built while
  the other is shown, so the count climbs on the trips that first bring a thing into view and then stays. On the built
  site, with `REPEAT=2` (24 trips, twice): 99 at the first arrival, 202 after the first round (the +9 to +11 after
  "light" are the camp's props, planks and burnt ground, the eagle and a few more model textures first seen on that
  walk; the +4 to +7 after "farm" the farm's; the rest arrive with the world's models), then 202 on every trip of
  the second round except one, on coming back in from its "light" trip, when the room's own corners were first drawn:
  +20 in one run (sofa corner: pillows, chess set, tall table, pipe lamp, a 768 x 474 canvas), +48 in the other (the
  same, the cat statue and 25 book-spine canvases of 64 x 384, with +50 geometries); flat to the end after that.
  Textures made anew each trip (the aurora's target, the land's height map, a
  2048 px canvas, the small canvases) are deleted with the old ones, so they come and go in step. Geometry stays
  flat. Nothing leaks; a texture count that keeps climbing on a repeat of the same trips would.
- **How much** (bytes on the wire, measured on the built site, December 2026): the curtain waits for 1.6 MB (the
  world's code 0.3 MB, the seven scans 1.3 MB); the wood's needles (0.18 MB) and all 24 models (3.8 MB) come while
  the walker is still indoors or within the first half minute outside, in the order above; recordings are 0.6 to
  0.75 MB at the door (the campfire's comes as soon as it is in earshot), 0.84 MB after a minute at the cabin, 1.0 MB
  once every place has been visited. All the world's own files together: about 6.6 MB. Largest single files: pier,
  rowboat, camp, horse, fishing boat, dog, sheep (each 0.26 to 0.33 MB); the largest scans are snow and rock (0.3 MB
  each, 1024 px).

This needs React's `Activity`, which the React inside Next has and the one the tests run on has not; without it the
world is built at the door, a piece at a time.

## The game: twelve lights

The hunt is the game outside, and it should stay quiet: one line of the terminal's voice at a time, no numbers flying.

- **The lights** (`huntSpots.ts` `HIDING`, laid out by `layoutOf` in `lightHunt.ts`, drawn by `HiddenLights.tsx`): one
  per place, ids are the places' (the farm's has fallen into the geyser east of it). Each has a `challenge` and four
  spots it can hide in, each spot with its own `hint` and `reveal`; what follows describes the first hunt's spots. Seven are
  `walk`: go up to it (within 2.1 m along the ground and 1.9 m up or down, so not from the pier's boards over the one
  under them). Some hide where one has to look: under the land end of the pier, deep in the ice cave over its
  crystals, behind the elves' house. Five have to be won (`wispRules.ts`, a small state machine each): `snowball` (up
  in a tree of the wood, a target for `targets.ts`), `sledge` (rides along with the sledge and races home part way
  down; it comes along when the sledge passes within `BOARD`, 10 m, and a rider who steers wide of one waiting beside
  the run still takes it from `BOARD_WIDE`, 15 m: it then flies across to the sledge over `GLIDE` seconds), `geyser` (goes up with an eruption seen from near; HiddenLights keeps its own `Cycle` from
  `places/geyserCycle.ts`, in step with the geyser's, and tells the HUD how long till the next burst), `stars` (waits
  high over star hill until the telescope is used, then comes down to the walker), `ice` (frozen in under the lake's
  ice: three cracks free it, from jumps landing near it or snowballs on the ice; a phone jumps with its button). At most half
  are won; the first ones near the door stay plain.
- **Hiding** (`glowAt` in `huntRules.ts`): a light shows itself only within its `reveal` metres (12 to 22; the first
  by the door 28, the star over the hill always), fading in from the edge; beyond, a soft glint swells and fades every
  6.5 seconds, seen only by whoever looks roughly its way (`glintSeen`), so looking round is rewarded. A light under
  something keeps its folds low (`squat`). The first light stands in the view from the door, by the snowmen, to show
  how it goes; after the first catch (whichever light it was) the terminal says how the rest are found.
- **What a light looks like** (`wispLook.ts`): a heart with two arms of green and violet turning round it like a
  pinwheel, and bands of the two colours climbing its folds. Nothing else in the world turns like that (the cave's
  crystals glow, lamps glow), so a light is always told apart; the cave's hangs over the crystals, under the vault.
- **Finding them**: inside `NEAR` metres hot and cold (a word: cool, warm from about 17 m, warmer from 11 m, hot
  within 7 m, where every light is already in sight; `HOT` and `WARMER` in `huntRules.ts`; the hint and a faint ping that comes quicker and
  climbs an octave, `pingEvery`, `pingPitch`; from warmer on, the screen's edges breathe green with every ping, sound
  on or off: `HotEdge` in `HuntHud.tsx`); the geyser's and the ice's hints say how far along they are (`liveHint`), and before that where they hide.
  The needle that points from afar comes out only after `NEEDLE_AFTER` seconds without a find. Tolling the church
  bell (`tollForLights`; its hit box reaches down to the snow in the gateway, so it is rung from the ground) stands
  every light still out there up as a pillar for twelve seconds; the HUD suggests it once a trip to somebody who has
  found nothing for a while. Somebody who waits by the geyser's pool for 20 s, its light still in it, gets the next
  burst 12 s later (`hurryGeyser` in `places/geyserCycle.ts`: every clock of the same seed, the drawn geyser's and the
  hunt's, brings the same burst forward, even one made later).
- **The lake's ice** (`iceCrack.ts`, `IceCracks.tsx`): every crack is drawn where the blow came from, a star of
  hairlines and one running back to the light, lit from below near it; the third breaks a hole of black water with
  shards thrown up round it, and the light rises through. The frozen light is its glow under the ice until then.
  Landings are counted by the feet (`landings` in `stride.ts`), so none is missed at a low frame rate, and a jump
  pressed while still in the air goes off on landing; one that lands within 9 m but too far (`NEAR_MISS`) turns the
  hint to "closer to the glow. land right over it." for four seconds.
- **Near misses** (`nearMiss` in `lightHunt.ts`, `missSign` in `huntRules.ts`): a snowball that comes within 6 m of
  the ice's light, or 4 m of the tree's (`WIDE_R` in `HiddenLights.tsx`), and falls in the snow without hitting
  anything turns that light's hint to "closer to the glow" in a thrower's words for four seconds. A target that wants
  to hear of this gives `near` and `missed` (`targets.ts`); each ball keeps the one it came nearest to (`brushPast`)
  and tells it when it lands (`landedWide`).
- **Thumbs**: on a phone the right thumb has round buttons over the look area (`ThumbButtons` in `WorldHud.tsx`):
  what is pointed at (when something is), and under it a snowball and Jump side by side, Jump in the corner. Jump goes
  off on the press (`jump` in `wishes.ts`, read by `useStride` as Space is, buffered in the air the same way), so the
  lake's ice is cracked by jumping on a phone too. They sit at `bottom-24` (on a phone on its side 48 px and lower)
  and are put away while the map is open. Below the top row nothing that takes a touch lies on the left 45% of the
  view, which is the stick: on a phone the "slow? 2D terminal" link is a pill in the top row (`SlowLink`; with a mouse it stays low in
  the middle, `SlowHint` in `TerminalCanvas.tsx`), and the command line and Tour bar under the view are put away
  while walking outside (every key is the walk's there, and the tour flies round the room; the Terminal pill is the
  way back). On a phone on its side the line and its note keep to the left 56% and what is pointed at to the right
  36%, so they sit side by side; on a phone a place's name comes up in the same column under the line and its note
  (with a mouse it stays big over the view). The line and its note
  step aside while the closing card or the map is up. The "left thumb walks · right thumb looks" pill at the bottom
  fades once the stick has been pushed a full reach and the view dragged 80 px, or after 20 s of walking about
  whatever was done, and comes back only to somebody who has not done both and has stood 45 s with no thumb on the
  glass (`thumbHint.ts`, fed by `ThumbWalk.tsx`; seconds of walking about count indoors and out, not the trip
  through the door). On a phone held
  upright the map's paper hangs just under its tabs. `recheck/phoneworld.mjs` plays the whole hunt with the thumbs
  and reports anything on the screen lying on anything else (`DEVICE=` Pixel 7, iPhone SE, either way up), the
  walking pill's state, how far under the tabs the paper starts and how long each "noted:" line stayed up.
- **Throwing on a phone**: a target with `assist` (the tree's light, the ice) catches a throw within 0.2 radians of it
  on a phone (0.07 with a mouse): the ball is sent on the arc that lands on it (`assistAim`).
- **Catching one**: a thin ring in the light's two colours opens round it on the screen, it flies off the way the
  walker looks and up towards the aurora over 5.5 s (`homeward` in `wispRules.ts`, low enough to stay in sight most
  of the way) as a bright bead never under 14 px (`headPixels`), shedding sparks that live 3.6 s and are laid along
  the way it came even on a slow frame (`sparksDue`); where it arrives a burst of sparks flies apart, a wide slow
  ring opens and the sky flares (`huntSky.flare`, falling over 3 s: every curtain of the aurora half as bright again by `uFlare` in
  `auroraShader.ts`, the arc a little past its best, the aurora's colour on snow, fog and sky only 15% more, `FLARE_TINT`;
  it used to be 50%, which turned the sky between the curtains to a green haze with bloom on). All in `CatchFx.tsx`, `catchFx.ts`; the buffers are made once. It rings its own
  note of a scale that climbs with every catch (`huntSound.ts`), the count on the HUD glows for a moment, the terminal
  says how many are home (7 s, the first 9 s), and the aurora stays a little brighter for each (`huntSky.home` in `skyStep.ts`). The last
  raises the storm, turns the head up at the sky and puts up a closing card with the time hunted and snowballs thrown
  (`huntRecord.ts`, kept in `localStorage` beside the found ids); place names wait while it is up.
- **Best time** (`finishHunt`, `best` in `huntRecord.ts`; `bestLine` in `huntRules.ts`): finishing keeps the fewest
  seconds any hunt took. The closing card says it quietly (kept, beaten, or still standing) and offers "start over"
  beside "keep wandering" (`StartOver.tsx`, asked twice, R on a keyboard; the card steps aside while the map is open,
  which has its own); the notes under the map show the best and this hunt's time. Starting over keeps the best.
- **Sounds, measured**: rendered off line and weighed A-weighted (`scripts/recheck/huntsound.mjs`, which also
  writes them as WAVs): pings -42 dB(A) at the edge of the range to -34 hot, 880 to 1760 Hz; the catch chime -29 to
  -25, G major pentatonic from G4 and in tune; the ice's crack -29 and its break -25; the bell -25. Nothing peaks
  above -9 dBFS.
- **Notes** (`huntNotes.ts`, `huntNotesLive.ts`, `MapNotes.tsx`): small things to do besides the hunt, listed under
  the map (on a phone, either way up, the map and the notes are two tabs over the map, the notes' with their count:
  `Tabs` in `WorldMap.tsx`; the paper and the credits are one tab, the notes and "start the hunt over" the other) and kept in `localStorage` (`terminal3d-notes`): pet five of the eight kinds of animal, ride the sledge, toll the bell,
  see the geyser blow, throw 20 snowballs, catch a yule lad at his mischief (in season), get into the hot spring.
  They are ticked by what touches say (every touch is told to `touchHeard` in `touch/touches.ts`), by throws, by the
  geyser seen from near and by a lad frozen under a stare; when one is ticked a quieter line goes under the
  terminal's line or the hint (`sayNote` in `huntNews.ts`: queued, never in their place). Each stays `noteSeconds`
  (5 s, a long one up to 10), a queue of them one after another with a blink between, and its time stands still while
  the map or the closing card hides it (`holdNotes`), so it is never used up unseen.
- **Again, somewhere new**: the map and the closing card offer to start over (R, or the button on a phone); the best
  time stays. The first hunt always hides the lights in their first spots (`HIDDEN_LIGHTS`, `layoutOf(null)`), so the
  opening teaches the same way every time. Starting over counts the hunt on (`hunt` in the record) and deals a new
  `seed` (1 to 3^12 - 1 = 531440, never the last one; `newSeed`, `SEEDS`), kept in the hunt record (`terminal3d-hunt`)
  so a reload mid-hunt finds the lights where they were; digit `i` of the seed written in base 3 picks the `i`th light's
  second, third or fourth spot (`LATER` = 3 of them), so `COVERING_SEEDS` (429240, 143080, 224840: digit `i` is `i`,
  `i + 1`, `i + 2` mod 3) between them use every spot. A seed dealt before there were four spots (up to 4095) is still
  a layout, just not the one it was. `currentLights()` is the layout now: the lights, the frozen one's
  cracks, the bell's pillars, the map's dots, the needle and the fox all go by it. A light keeps its challenge wherever
  it hides: the tree's in a spruce, the ice's under the ice, the geyser's at the geyser, the sledge's by the run (where
  the unsteered sledge comes within `BOARD` of it with `RIDE` still to go; `sledge.test.ts` rides steered runs past
  every later one), the star over star hill (within `STARGAZE` of the
  telescope). `huntSpots.test.ts` checks every spot stands on ground or boards that can be walked, a light walked up
  to within `REACH_UP` of the eyes and outside the cabin, the pier's things, the cave's walls and the spring's
  furniture, and that no two lights' spots lie closer than what wins either reaches. The closing card says which hunt
  it was ("your 2nd hunt: found in …"); the best time is kept over every hunt, whatever the layout. A new spot: add it
  to its light in `HIDING` (keep four per light, or `layoutOf`'s base-3 digit per light and `COVERING_SEEDS` no longer
  cover them), look at it from the walker's eye, and play it with `HUNT=2 SEED=…`.
- `window.__hunt` (`huntPeek.ts`, up while the world is outdoors): read-only copies of the hunt number, the seed, where
  this hunt's lights wait and where any seed would put them, for the check scripts.
- `scripts/recheck/outside.mjs` plays all of it, every challenge included, on the first hunt; `HUNT=2` (`huntTwo.mjs`)
  starts over, reloads (`SEED=` writes that seed into the record first) and checks the layout survived, tolls the bell
  and matches the pillars to the layout, and wins every light where `window.__hunt` says it waits, the plain ones
  walked up to with W from 2.7 to 4.2 m. The three `COVERING_SEEDS` between them play every later spot.
  `phoneworld.mjs` `HUNT=2 [SEED=n]` (`phoneHuntTwo.mjs`) does the same on a phone with the thumbs where it can: the
  stick, Jump, the snowball and use buttons, the map's start over tapped; getting to each light is a teleport and says so.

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
  pile of the scanned shore rocks in the stone look (snow on top, wet and dark at the waterline, whitewash under
  the perch), one more. It is out of reach on purpose: the scan cannot fly.
- **Geyser** (`places/Geyser.tsx`, `geyser*.ts`), on the flat east of the farm at (75, 14). A sinter mound with a
  roped-off pool, 3 draw calls and 5k triangles: the still part (stone look), the pool, and one cloud of at most 170
  puffs (140 / 85 / 50 on medium / low / minimal) that is the column, its steam and the wisp over the pool. `Cycle`
  (`geyserCycle.ts`) is its clock on the world's time: 60 to 100 s of quiet, a dome, a burst of 10 to 15 m, one time
  in three a second smaller one; the puffs work out where they are from two numbers a burst, so nothing is uploaded
  while it plays. Sound is made of noise (`waterNoise.ts`); by the rope the pool simmers with the hot spring's
  recording, which `earshot.ts` fetches there.
- **Waterfall** (`places/Foss.tsx`, `foss*.ts`), off a bench of basalt on the north face of the west hill, lip at
  (-85, -33). 4 draw calls: rock (19k triangles near, 8k in plain columns from 60 m, 38 m on `low` / `minimal`; it
  throws a shadow only near), ice (1.4k), all live water as one sheet and shader (1.7k: brook, fall, pool, outflow)
  and mist (78 / 60 / 30 / 14 puffs, no drops on `minimal`); ice and mist are hidden past 120 m. The pool lies in a
  hollow that is the one thing here written into `terrain.ts` (the last entry of `HILLS`, a negative one). The
  columns stand back under the cap behind the fall, so one can walk through; `fossLayout.ts` has the solids that
  keep the walker out of the bench, from the beach and from the hill.
- **Yule** (`places/Yule.tsx`, `yule*.ts`) is not a sight and is on no map: it is there for whoever comes on the right
  day of their own calendar (`yuleCalendar.ts`, pure functions of a `Date` in the visitor's time zone; `yuleClock.held`
  pins a moment for tests and photographs, as `skyClock.held` does). 12 December to 6 January the Yule lad of the
  day (the one who came down last night, after Christmas the one who leaves today) is at his mischief at a spot of
  his own (`yuleLads.ts`): one figure built in code on eleven bones (`yuleFigure.ts`, every piece rigid on one bone,
  one skinned mesh, smooth, every joint capped by a ball on the bone below it so no pose opens a gap, about
  6.6k triangles, 2.9k on `low` / `minimal`), a pose per lad (`yulePose.ts`) and a shy mind (`yuleMind.ts`: stops dead
  when stared at, runs behind his cover when somebody comes within 6 m, squats, peeks, comes back). He has a `Watch`
  like any animal and is left alone past 90 m. The others down from the mountains stand in a ring round a peat
  smoulder south-west of the elf rock (`yuleGathering.ts`): coarser figures (about 2.9k triangles each), posed once
  and baked into one still mesh, one draw call, not drawn past 130 m; 12 / 10 / 6 / 3 of them by tier. They go when
  somebody comes within 16 m without looking at them (or walks in among them) and are back once nobody is within
  32 m looking their way. The rest of the year small boot prints lead off to the mountains.
  A shoe stands on the cabin's window sill through December (a gift or a potato in it from the 12th), a candle and
  leaf bread in the window and a paper star in the church's from the first Sunday of Advent; the Yule Cat (the farm
  cat's model 46 times its size, black, posed once a showing) stands on the rim for a few seconds every minute and
  a half from 1 December; New Year's Eve has a bonfire on the far shore and rockets round the visitor's midnight,
  6 January elf lights round the elf rock (`yuleSky.ts`, one cloud of points each, worked out in the shader).
  `yuleTier.ts` thins sparks, dancers, prints and the ring on `low` / `minimal`. Nothing is downloaded for any of it.
  To see another day, set `yuleClock.held = new Date(2026, 11, 24, 21)` (months count from 0) before the world
  mounts, from a test or a throwaway component; `null` goes back to the browser's clock.
