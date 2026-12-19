# Handoff: the 3D room and the world behind its door

Page: `/blob` (`out/blob.html` after `npm run build`). Goal from Tómas: "go nuts… make an immersive world". Everything
below is merged to `main`, which deploys by itself (`.github/workflows/deploy.yml`).

## What exists
- **Room** `src/components/terminal`: readable CRT with scrollback and suggestions, 66 touchable things (`touch/`), a
  two-minute film cut to the music (`film.ts`), Pong and 23 more games on the television (`games/`, see its README).
- **World** `src/components/terminal/world` (README there is the contract): Iceland at night behind the door, 13 places
  and creatures in `places/`, sledge, snowballs, map, 12 hidden lights that wake the sky, thumb controls on phones.
- **Music** `scripts/score`: two orchestral pieces rendered from code to `public/audio`.
- **Scanned surfaces** `world/scans.ts`, packed by `scripts/bake-scans.mjs` (CC0, Poly Haven).

## Done 18 Dec: real models and real recordings
Every animal outside is now a downloaded model, baked small, and most sounds are recordings. `credits` in the terminal
lists the makers (also `public/models/CREDITS.md`, `public/audio/world/CREDITS.md`, and a line on the map).
- **Pipeline**: `scripts/creatures.mjs` holds one recipe per model (Sketchfab uid, licence, size); `node
  scripts/bake-creatures.mjs <cache> public/models/world <name>` fetches (needs `SKETCHFAB_API_KEY`), fits, thins,
  compresses and rewrites the credits. `creatures/models.ts` loads them, `creatures/actor.ts` plays clips,
  `creatures/quadruped.ts` walks models that came without a walk. All are preloaded when the walker gets up.
- **Whale** (Allie2k), **horses** (Bazsi1986: one draft horse, three coats from its atlas, walk and tolt), **sheep**
  (kenchoo: 8 with horns and a lamb, own four-beat gait), **arctic fox** (raven-woods, *made with Meshy AI*, credited
  so), **owl, ravens, gulls** (`places/Birds.tsx`, new), **seals** on a skerry west of the pier (`places/Seals.tsx`,
  new: they flee into the water), **Samur the farm dog** (`places/Dog.tsx`, new: follows, sits, three tricks).
- **Wood**: scanned needles, rocks and stumps from Poly Haven (`scripts/bake-foliage.mjs`, `bake-nature.mjs`).
- **Sound**: 19 recordings, all CC0 or public domain, in `public/audio/world` (`scripts/sounds.mjs`,
  `bake-sounds.mjs`, played by `src/utils/recordings.ts`, synthesis stays as the fallback until a file has loaded).
- **Tools**: `recheck/model.mjs` (six views of a glb), `bones.mjs`, `profile.mjs`, `loudness.mjs`; `piece.mjs` takes
  `QUICK=1 SIZE=w,h` for machines without a graphics card.
- **Provenance to glance at**: the horse has leftover object names `horse-shire-tail-print` (a 3D-print file of
  unknown origin may be inside it); the crow's material is named `M_Crow`. Both judged fine, neither proven.
  Still do not use "Fox-rigged" (`b8a7c0e7...`) or the "Henry" horse (looks like a re-uploaded shop asset).
- **Second wave**: ptarmigans on the slope towards the star hill (`places/Ptarmigans.tsx`: a museum grouse scan
  turned white in the shader, they flush when walked up on), a farm cat (`places/Cat.tsx`, kenchoo; one clip, the
  rest of its poses are made in code), real eiders on the fjord (museum scan, hens recoloured), an adult standing
  gull (MangyMedusa), dark sheep lifted, stumps reshaped, the flying owl coloured like the sitting one.
- **Third wave**: a reindeer herd on the hill south of the wood (`places/Reindeer.tsx`, best3deu's low-poly model
  with antlers and coat made in code; they watch and move off), the farm repainted from scans
  (`places/farmMaterial.ts`: boards, straw bales, turf, lit rooms behind the windows), the pier with a scanned
  rowing boat (donnichols), barrel, chest and lifebuoy (`scripts/bake-pier.mjs`). `world/strike.ts` frees the
  world's shapes and textures on the way home (counts are flat from the second visit on).
- **Fourth wave**: cabin, campfire, lighthouse and hot spring repainted from scans like the farm
  (`places/dressLook.ts`, `stoneLook.ts`); `recheck/strip.mjs` steps time so motion can be judged without a GPU, and
  with it planted feet were made to stay put on every animal; a whole-visit regression (`recheck/outside.mjs`,
  `visit.mjs`, `leak.mjs`, `phoneworld.mjs`) passes; far herds are posed less often on low quality
  (`creatures/thrift.ts`). A first visit outside downloads about 9.3 MB (models 4.0, music 2.2, scans 1.6,
  recordings 1.0, code 0.6).
- **Fifth wave**: the last hand-drawn places are dressed from the scans with no new downloads: ice cave (glacier
  ice in `places/iceCaveShaderIce.ts`, scanned rock at the mouth, icicle fringe), elf rock (`elfRockLook.ts`,
  `elfRockStones.ts`: lava with moss and lichen, lit rooms behind the windows, trodden paths), star hill and
  telescope, cairns, signpost (11 draw calls to 1), snowmen, sledge and the frozen lake with two pressure ridges
  (`places/fineLook.ts` adds brass, enamel, steel, glass, knit, packed snow, twig and rope on top of `stoneLook`).
  New on the sledging hill: two start poles. The lake's ridges have no collider. Motion: hooves are locked to the
  snow while planted (`places/horsesPlant.ts`), the owl flies round the spruce crowns (`woodOwlWay.ts`) and the owl
  and gull swaps cross-fade (`creatures/fade.ts`), the cat crouches and leaps in an arc that clears the bale, dog paws
  hold their height, the reindeer scrape drags along the snow. `strip.mjs` takes `with=File:Component` and `fov=`.
  Still rough: owl wings shrink rather than tuck, the gull fades with wings open, the cat's leap down is a steep
  dive, a halted horse may take up to four tidy steps.
- **Sixth wave**: the backdrop is reshaded (`world/landShader.ts`, `seaShader.ts`, `snowTile.ts`): basalt
  mountains in terraces, wind-combed snow from a tile made in code, pancake ice and wet shingle at the shore
  (`scan-shore.webp`, CC0, +124 kB before the curtain: seven scans now), rounder stars, Milky Way, moon halo; fewer
  lookups per pixel than before. The cave's ice is scalloped cups (26 noise lookups to 4, with a low-tier path never
  rendered), the icefall is fused columns, cairn snow sits on ledges (`cairnsLook.ts`). Animals cost what is seen
  (`creatures/sight.ts`, README "What an animal costs, and who pays"): skinned meshes are frustum-culled again,
  unseen animals skip mixer and bones, pose rate falls with distance, shadows only within 36 m, flocks thinned on
  low and minimal. `recheck/herd.mjs` counts it: skinned meshes drawn at door / farm / wood / sea went from
  24 / 26 / 20 / 20 to 18 / 10 / 0 / 1 on high. `strip.mjs` now poses every animal every step unless `see=1`.
  Left for later: the wood is the biggest phone cost (about 430k triangles from the door), cairns (43k) and the ice
  cave hall are never culled, frozen grass on scoured slopes reads as a dirty patch, low and minimal tiers were
  counted but never looked at.
- **Seventh wave**: scenery pays by distance (README "What the scenery costs"). The wood has three shapes per tree
  dealt by distance with a dithered hand-over (`places/woodLod.ts`): from the door 431k triangles became 125k on
  high and 79k on minimal; whole door frame 1005k to 514k on high. Cairns are one mesh each and hide their stones
  far off, the ice cave is culled, and `world/shade.ts` lets places cast shadows only near the moon's square. Low
  and minimal tiers were photographed and found sound. Three sights that are not lights (`world/sights.ts`, small
  dots on the map): a turf church with a bell west of the cabin (rings on the visitor's hour and on the rope), a
  puffin cliff with a sea stack on the east shore (CC BY puffin, 48 kB; they fly rounds, hide in burrows when
  touched), and a fishing boat at anchor east of the pier (CC BY, 285 kB). Motion: owl and gull fold wings by
  bone (`places/birdsFold.ts`), ravens hop and brake, the cat reaches down off the bale (`catDrop.ts`), horses
  take two tidy steps at a halt, dog tricks catch up after being out of view.
  Still rough: owl wings droop mid-unfold, the gull has no leg bones, church is a dark lump from behind, the cliff
  columns are plain prisms, puffin wings are the ptarmigan's, animals are not kept out of the churchyard, new
  sounds never heard, door on high went from 133 to 158 draw calls, shadows and cairn stones switch without a fade.
- **Eighth wave**: ground cover (README has the tier rules): a heath map baked once (`world/heath.ts`) tells both the
  land shader and a ring of instanced frosted tufts and stalks (`GroundCover.tsx`, at most 24k triangles on high,
  40 tufts on minimal) where wind has scoured the snow. Door cost: elf rock past 60 m, the cabin's hidden sides and
  under-sea land tiles are dropped (door on high 546k to 503k triangles, 159 to 147 calls; minimal door 343k to
  289k). Two more sights: whooper swans on the lake ice (a museum scan given eight bones at load, `places/swans*`;
  they sleep, wake, call and waddle off) and a white-tailed eagle on a stack west of the seals (head turns only).
  The church has herringbone turf walls and a coursed yard wall, the puffin cliff jointed columns and bank
  burrows, cairn stones and shadows fade by dither (`shade.ts` `thinningShadow`), fox and reindeer stay out of the
  churchyard.
  Still rough: church back gable is a black plane, swan wings never open, the eagle's rock is nearly black, low
  and minimal heath is flat streaks, elf rock and far land swap at 60 m without a dither, door on high is 147
  calls (target was 135), the leak count steps once after the first light is lit and is flat after (not traced).
- **Ninth wave**: the sky has a life (README "The sky and the weather over a visit"; everything follows from seconds
  since stepping out, `skyClock.held` pins a moment). Aurora substorm every 190 s (`skyLife.ts`,
  `auroraShader.ts`): quiet arc in the north, breakup with folding rayed curtains, patches; first breakup about
  22 s after the door (`STEPPING_OUT`; the door faces south so the first seconds are stars only — Tómas to decide).
  Shooting stars, a fireball, a satellite (`skyStreaks.ts`, none on minimal). Weather cycle of 285 s: diamond dust,
  a cloud veil, a snow shower down the wind; `worldUniforms.uWind/uActivity/uWeather` shared by trees, tufts,
  smoke. Two more sights: a geyser east of the farm at (75, 14) erupting every 60–100 s (`places/geyser*`) and a
  half-frozen waterfall west of the lighthouse at (-85, -33) (`places/foss*`, one negative hill in `terrain.ts`).
  Door on high is 129 draw calls (cairn lights merged, antlers skinned into the reindeer, steam/prints/whale
  culled). The leak step after a light is room furniture and kept downloads first drawn, not a leak (README).
  Church gable boarded with tar sheen, eagle's rock rebuilt from shore rocks, elf rock dithers over 52–60 m,
  low/minimal heath has tussocks.
  Still rough: the waterfall reads only from the shore side, geyser is hidden from the cabin by the farm, curtains
  are soft and the corona is not crisp, the moon does not move, animals and tufts are not kept off the geyser and
  waterfall, the waterfall's far rock swaps without a dither, nothing in the sky was seen in motion.
- **Tenth wave (the game)**: Tómas asked to focus on the game. The twelve-lights hunt now has a goal line on stepping
  out, lights that hide (dark beyond 12–22 m with a faint glint, some under the pier or deep in the ice cave),
  warmer/colder words with each light's hint and a ping inside 25 m, the needle only after 75 s without a find, a
  climbing note per catch and an aurora that stays brighter per light, the church bell raising pillars over every
  light still out, five challenges (snowball the tree light down, race the sledge, catch the geyser burst with
  signs as the pool rises, telescope star, crack the lake ice three times), an ending card with time and throws,
  saved progress and "start the hunt over" on the map, aim assist for thumbs (README "The game: twelve lights";
  `world/hunt*.ts`, `wispRules.ts`, `HuntHud.tsx`). Also: Yule by the visitor's calendar (`places/yule*`: thirteen
  Yule Lads from 12 Dec, each with his own mischief and shy, the rest gathered by the elf rock, the shoe in the
  window, the Yule Cat on the ridge, New Year rockets; `yuleClock.held` pins a date), waterfall/geyser reworked,
  a NaN in the pier's bump shading that bloom spread into a white fog fixed at the source (`pierLook.ts`, guard
  in `finiteLight.ts`), phone landscape gets the full height outdoors, map labels never overlap (`mapLabels.ts`),
  sheep texture 768 px. Downloads: about 1.6 MB before the curtain, 6.45 MB of the world after a minute.
  Still rough: the lads' beards read as icicles, the waterfall's stepped heads and snow slabs still look blocky,
  the geyser's first wait can be 100 s, the cave light can read as the crystals' own glow, nobody has heard the
  new sounds, nothing played on a real phone or GPU, the room's furniture (about 1.9 MB, unversioned) keeps
  downloading during the first minute outside.
- **Eleventh wave (game feel)**: every hunt sound was rendered offline and measured (`recheck/huntsound.mjs`): pings
  were under the wind and the music and now climb one octave, 880 to 1760 Hz, -42 to -34 dB(A); the ice crack
  is a snap and a whistle, the third crack breaks with shards. A catch draws a ring round the light, the light
  flies off ahead of the walker with a trail of sparks and flares the aurora; the counter pill glows; when hot the
  screen edge breathes with each ping (`CatchFx.tsx`, `catchFx.ts`, `HuntHud.tsx`). Lights are a green and violet
  pinwheel (`wispLook.ts`) so they never read as crystals; the cave light sits over the crystals. Lake ice shows
  hairline cracks from each hit and a hole with the light rising through (`IceCracks.tsx`, `iceCrack.ts`).
  Waiting 20 s by the geyser pool hurries the next burst (`hurryGeyser` in `places/geyserCycle.ts`). Glints are a
  soft pulse seen only when facing the light. Notes on the map (pet every animal, sledge, bell, geyser, 20
  snowballs, a Yule Lad in season, hot spring; `huntNotes*.ts`, `MapNotes.tsx`). The first light is by the
  snowmen in the opening view, and the first catch teaches "warmer" and the signpost.
  Still rough: nobody has heard the sounds, sparks and ring only seen at 3 fps, the yule note never exercised.
- **Twelfth wave (readable game)**: a caught light flies home over 5.5 s as a bright bead never under 14 px with a
  trail of sparks that live 3.6 s and are laid along its way even at 2 fps, and arrives with a burst, a slow ring and
  the sky's flare (`CatchFx.tsx`, `catchFx.ts`). Hot is within about 7 m (where every light is in sight), warmer 11 m,
  warm 17 m (`HOT`, `WARMER`); the first catch line fits any light and stays 9 s (others 7 s). "noted: …" lines are
  queued and shown under the line or the hint, never in place of it (`sayNote`). Pet five kinds of animal, not all
  eight. Jumps: landings counted by the feet (`landings` in `stride.ts`), a press in the air goes off on landing, and
  a landing near but too far from the ice's light says "closer to the glow". Newcomer pass on desktop and Pixel 7:
  the arrival ring was half the screen (made 15 degrees), the note line was too dim to read on a phone (gray-300 in a
  box now) and said "on the map" ambiguously ("done; the map lists the rest"). outside.mjs waits for the map to close
  before moving (its 14 m reading had been taken at the old spot), reads the first catch line before photographing,
  and checks the near-miss cue and buffered jumps on the ice.
  Still rough: nobody has seen the flight at a real frame rate; the burst is faint from 150 m; phones still need
  snowballs for the ice.
- **Thirteenth wave (thumbs, near misses, a quieter flare, best time)**: phones get a Jump button in the corner under
  the right thumb, beside the snowball (`ThumbButtons` in `WorldHud.tsx`, `jump` in `wishes.ts`, read by `useStride`
  as Space is and buffered in the air the same way); it goes off on the press. The ice now says "jump on it, or throw
  snowballs" to everybody, and `phoneworld.mjs` cracks it free with taps of Jump. The buttons moved up to `bottom-24`
  (the snowball had sat on the "Running slowly?" link's edge) and are put away while the map is open (in landscape
  its notes are where the buttons are); the script reports anything a button covers (`DEVICE=` Pixel 7, iPhone SE,
  portrait and landscape). A snowball that comes within 6 m of the ice's light (4 m of the tree's)
  and falls wide says "closer to the glow" in a thrower's words for four seconds (`brushPast` / `landedWide` in
  `targets.ts`, `nearMiss` in `lightHunt.ts`, `missSign` in `huntRules.ts`). The arrival flare washed the sky into a
  green haze with bloom on: the aurora's colour over snow, fog and sky rose 50% (the fog and the sky between the curtains follow it), now 15% (`FLARE_TINT`), and
  the curtains themselves are brightened by half instead (`uFlare` in `auroraShader.ts`), so the dark between them
  stays dark and the land does not change. Judged on the high tier from where the walker stands, desktop and Pixel 7
  (`recheck/flare.mjs`, which pins the tier and slows the page's clock so a picture lands within a second of the
  light): before, the sky lost its structure for about three seconds; now it brightens with the rays kept, but the
  substorm's own brightening over the same seconds is as large, so how visible the flare is depends on the moment.
  The arrival ring is unchanged at about 15 degrees and was photographed on both. Finishing keeps a
  best time in the hunt record (`finishHunt`), said on the closing card ("your best time now", "a new best", "your best
  is still") with a "start over" beside "keep wandering" (`StartOver.tsx`, out of `WorldMap.tsx`), and shown in the
  notes under the map; starting over keeps it. `outside.mjs` throws wide of the ice and the tree, checks the card and
  starts over from the map; it waits for what it expects to read rather than for fixed short times where it changed.
  R had never started the hunt over while walking: the walking keys stop every key from reaching the page, so R now
  goes through them (`pressRestart` / `onRestartKey` in `wishes.ts`).
  Still rough: the flare can only be judged from stills at 1 to 2 frames a second; the best time counts seconds
  spent outdoors, so a hunt spread over many visits is slow by design; nobody has pressed the Jump button with a real
  thumb. On an iPhone SE upright the "Running slowly?" link lies where the left thumb starts the stick (the script's
  walk there did not move), the map leaves no room for its own picture under the notes, and on a phone on its side
  the "use" button (what is pointed at) can still cover the line's note for a moment.
- **Fourteenth wave (small phones)**: the hunt laid out for phones, an iPhone SE first. The "Running slowly?" link
  lay where the left thumb starts the stick and took the touch: on a phone outdoors it is a "slow? 2D terminal" pill
  in the top row (`SlowLink` in `WorldHud.tsx`, `useTooSlow.ts`; with a mouse it stays low in the middle); a stick
  drag from where it was now walks 1.8 to 1.9 m on every phone tried. The command line and Tour bar under the view are
  put away while walking outside on any phone (every key is swallowed by the walk there, Tour flies round the room,
  and the HUD's Terminal pill is the way back; they come back indoors): the view gains about 60 px (iPhone SE
  381 to 440 px tall, Pixel 7 652 to 711). The top row and the map are one column, so the map always starts under the
  row however many lines it wraps to; on a phone (narrower than 640 px or shorter than 500) the map has two tabs,
  "map" (the paper alone, as big as it goes: iPhone SE 270 px, was 220 with no room for its notes; Pixel 7 380; SE on
  its side 210, was 140) and "notes n/7" (the notes, the credits and "start the hunt over"; on its side the credits
  sit beside the paper instead), `Tabs` in `WorldMap.tsx`, tested in `WorldMap.test.tsx`; a big screen is as before.
  On a phone on its side the line and its note keep to the left 56% and the use button to the right 36%; on a phone a
  place's name comes up in the HUD's column under the line and its note instead of over the view (on an upright SE
  the name at 18% lay on the line, on its side at 42% on the note). The line, its note, the walking hint and the
  slow pill step aside while the map is open; the line, the note and the thumb buttons while the closing card is up,
  and the card itself while the map is open (on the desktop it lay over the map); the card sits under the top row on
  an upright phone and is packed tighter just under it on one on its side, where it ran off the bottom.
  `phoneworld.mjs` now plays the whole hunt with the thumbs: the stick held forward walks up to all seven lights that
  are only found (from 3.6 m, the first from 6 m), Jump cracks the lake's ice, the use button tolls the bell, turns
  the telescope and starts the sledge, a look drag turns onto the tree's light and the snowball button knocks it down;
  getting to each place, the 5 m pitch for the tree and waiting out the geyser are teleports, and it says so. It
  photographs the HUD at its busiest (hint, hot edge, use prompt, note, closing card, map tab, notes tab) and lists
  anything on the screen lying on anything else or off it (top row, line, note, thumb buttons, walking hint, card,
  map parts, slow link). On the final tree: Pixel 7, iPhone SE and iPhone SE on its side all reach twelve lights and
  the closing card with nothing on anything at any of those moments.
  Still rough: the "noted:" line lives about two seconds, so on the SE on its side the screenshot (one frame a second)
  missed it although the page had it; the walking hint at the bottom stays up all visit; the status bar (camera
  presets of the room, fps) still takes a row under the view on an upright phone; nothing was tried on a real phone,
  a notch or Safari's toolbars.
- **Fifteenth wave (textures, notes, thumbs, the room's downloads)**: the texture count that crept 182 to 202 over
  nine trips is no leak. `recheck/leak.mjs` takes `REPEAT=2` (the trips twice over) and `TEXLOG=1`, which with
  `recheck/texlog.mjs` follows every WebGL texture made and deleted and names it by the three.js texture in the scene
  that owns it. three sends a texture to the card when something wearing it is first drawn, and the room and the world
  both stay built, so what is added are first sightings: after "light" the camp's props, planks and burnt ground, the
  eagle and a few more model textures (+9 to +11), after "farm" the farm's (+4 to +7); the aurora's target, the land's
  height map and some canvases are made anew each trip but the old ones are deleted with them. Two long runs of 24
  trips on the built site, the last on the final tree: 99 99 181 182 182 191 192 192 199 200 202 202, then 202 on every
  trip of the second round but one, on coming back in from its "light" trip, when the room's own corners were first
  drawn (+20 in one run: pillows, chess set, tall table, pipe lamp, a canvas; +48 in the other: the same, the cat
  statue and 25 book-spine canvases from `RoomExhibits.tsx`, +50 geometries), flat to the end after that; documented in the
  world README beside the downloads. The "noted:" line stays `noteSeconds` (5 s, up to 10 for a long one), a queue
  one after another with a 0.4 s blink between, and its time stands still while the map or the closing card hides
  it (`holdNotes` in `huntNews.ts`, called by `HuntLine`); it still goes under the line or the hint, never on them.
  On an upright phone the map's paper hangs just under its tabs (`TOP_UPRIGHT` in `WorldMap.tsx`), not in the middle
  of the space left. The "left thumb walks · right thumb looks" pill fades once the stick has been pushed a full
  reach and the view dragged 80 px, or after 20 s of walking about (the trip through the door not counted), and comes
  back only to somebody who has not done both and has stood 45 s untouched (`thumbHint.ts`, fed by `ThumbWalk.tsx`,
  read by `WalkHud`). The room's furniture: its 44 models each suspend until they come, so they come one after
  another, and somebody who walked out after 13 s pulled in 20 of them (2.6 MB: desk props, the shelf behind the
  desk, the sofa corner) during their first minute and a half outside (`recheck/arrivals.mjs` lists every file with
  the second it came and where the walker was). They are versioned now (see "Before deploying"), and a room model not begun when the
  walker steps out waits for them to come back in (`roomLoads.ts`, read by `Model` in `SceneModels.tsx`); one on its
  way or here is never held back. Measured on the built site: room files while outdoors 2.6 MB before; after, nothing
  for the whole minute, then 3 files (0.26 MB) in the second the walker pressed Q and 24 more (3.15 MB) within 16 s; the big pieces seen from the door come before
  anybody reaches it. `phoneworld.mjs` now says whether the walking pill is up, how far under the tabs the paper starts
  and how long each "noted:" line stayed on the screen, measured in the page: on the final tree, Pixel 7, the pill was
  up at the start and faded by the time the stick and look had been used, the paper 380 px wide starts 8 px under
  the tabs, and the three notes of the hunt stayed 6.2, 5.7 and 7.0 s; `outside.mjs` and `phoneworld.mjs` reach the
  closing card with nothing on anything.
  Still rough: a visitor who leaves early comes back to a room whose desk props arrive in the first seconds back; the
  first sighting of a place still uploads its textures on that frame (a hitch on a real GPU, unmeasured); nobody has
  seen the walking pill fade on a real phone.
- **Sixteenth wave (a second hunt somewhere new)**: finding the twelve again used to mean the same twelve places.
  Every light now has three spots (`world/huntSpots.ts` `HIDING`), each with its own hint in the same voice, and keeps
  its challenge wherever it hides. The first hunt always uses the old spots (`layoutOf(null)`, `HIDDEN_LIGHTS`), so the
  opening by the snowmen teaches as before. Starting over counts the hunt on and deals a seed (`hunt`, `seed` in
  `terminal3d-hunt`, `newSeed` in `huntRecord.ts`; a record from before reads as the first hunt, a later hunt whose
  seed was lost gets a new one at once); bit `i` of the seed picks the `i`th light's second or third spot, so a reload
  mid-hunt keeps the layout and seeds `s` and `s ^ 4095` use every spot between them. `currentLights()` feeds the
  lights, the ice's cracks, the bell's pillars, the map's dots, the needle and the fox. The later spots: cabin round
  the corner past the woodpile, or behind it under the eaves; campfire by the stump on the far side, or out past it
  towards the sea; spring under the bench, or in the dark behind the pool; star hill two other stars (telescope);
  sledge half way down the run, or at its foot (it boards within `BOARD` with `RIDE` to go); lake under the middle of
  the ice, or where the run comes onto it (the hint before the first crack says where, `iceSign(..., whole)`); the
  wood in a spruce on its north side, or in the tallest one deep in it; elf rock under the birch to the south, or low
  by the little green door; geyser down an overflow, or in its steam away from the farm (the far-off geyser line says
  where, `geyserSign(..., far)`); ice cave low by its pool under the lantern, or at the foot of the frozen waterfall;
  pier down in the moored rowing boat (`floor`: the boat's boards), or at its far end by the rod; lighthouse behind
  the keeper's hut, or under the foghorn's mouth. The closing card says which hunt it was ("your 2nd hunt: found in
  …", `huntLine`, `ordinal`); the best time stays one over every hunt and layout. `huntSpots.test.ts`: every spot on
  walkable ground or boards, a walked-up light within `REACH_UP` of the eyes and out of the cabin, the pier's things,
  the cave's walls and the spring's furniture; the tree's beside a spruce, the ice's on the ice, the geyser's at it,
  the star's within `STARGAZE` of the telescope, the sledge's beside the sledge's unsteered run with more than `RIDE`
  left; no two lights' spots closer than what wins either. `window.__hunt` (`huntPeek.ts`, read-only copies) tells
  scripts the hunt, seed and layout. `outside.mjs` `HUNT=2 [SEED=n]` (`recheck/huntTwo.mjs`) brings the first light
  home, starts over with R, writes the seed, reloads and checks the layout was kept, tolls the bell and matches the
  twelve pillars to the layout, walks up to every plain light with W from 2.7 to 4.2 m (the boat stepped down into
  from the pier) and wins the rest. On the final build (SwiftShader, 1 to 7 fps): the
  first hunt reaches the closing card as before ("your first hunt: found in 4 min", best kept, start over makes hunt 2
  with a seed); `HUNT=2 SEED=1365` and `SEED=2730` each reach "your 2nd hunt: found in 3 / 4 min" with the layout kept
  through the reload, all twelve pillars standing over that layout and every plain light walked up to (all 24 later
  spots between them; one more run that kept a random seed, 3076, also caught all twelve); `phoneworld.mjs` Pixel 7
  plays the first hunt with nothing overlapping; `leak.mjs` 99 99 181 182 182 193 194 194 199 200 202 202 textures,
  geometries flat at 306, no page errors. Every later spot photographed from the walker's eye (scratch
  `game18/contact-all-spots.jpg`).
  Still rough: the spots are found by sight only at 1 to 7 fps; the score line on the closing card wraps a word on a
  desktop; nobody has played a later hunt on a phone (`phoneworld.mjs` plays the first); the sledge's later spots
  count on the unsteered run (a sledge steered well wide of one does not board it); the alternatives are plain
  where they hide (no new props: there is still no outhouse, and the woodpile light stands round the corner, not
  behind the stack, which is against the wall).
- **Seventeenth wave (a fourth spot per light, a forgiving sledge, a later hunt on a phone)**: every light has a
  fourth spot (`world/huntSpots.ts`, each with its own hint): cabin along its west wall, the side nobody passes;
  campfire by the ukulele left leaning on a log; spring by the slippers left at the steps into the pool; star hill a
  star hanging low on the side of the lake (telescope); sledge by the dark rocks near the top of the run; lake under
  the ice near where the swans sleep; the wood in a spruce at its east edge; elf rock among the elves' lanterns on its
  north-west side; geyser at the foot of its mound by its sign; ice cave in its mouth under the icicles; pier by the
  ship's bell near the land end; lighthouse on the far side of the tower from the hut, inside the ring of boulders.
  `layoutOf` now reads the seed in base 3, digit `i` choosing the `i`th light's second, third or fourth spot
  (`LATER`); seeds run 1 to 3^12 - 1 (`SEEDS` in `huntRecord.ts`; an old seed up to 4095 is still a layout) and
  `COVERING_SEEDS` (429240, 143080, 224840) between them use every spot, which `huntSpots.test.ts` checks along with
  every seed 997 apart never using a first-hunt spot. The ice cave's waterfall spot stood on the shoulder of the rock
  slope under the cave's mouth and read as half in the rock: it is 0.9 m north of where it was and 0.8 m higher
  (69.2, -27.2, up 1.6), clear of the rock from the old view, from the west, the north and the cave's mouth. The
  sledge's light comes along from `BOARD_WIDE` (15 m) while riding, not only `BOARD` (10 m), and from further than
  `BOARD` flies across to the sledge over `GLIDE` (1.2 s) instead of appearing in front of it (`board` in the light's
  memory); the first hunt's, 4 m from the start, boards at once as before. `sledge.test.ts` rides nine steered runs
  (steering 0.2 to 1 either way, from the push or 1 to 2 s in) past every later sledge spot at 20 frames a second and
  wins each; three of them only pass the spot further than `BOARD` off. Steering hard from the push still loses it
  (the ride turns round and is too short, the first hunt's light too). The closing card's score line breaks only at
  its "·" (`ScoreLine` in `HuntHud.tsx`) and the card is `max-w-lg` from `sm` up: on a 1600 px desktop it is one line,
  on a Pixel 7 two, "your 2nd hunt: found in 4 min ·" / "2 snowballs thrown". `phoneworld.mjs` `HUNT=2 [SEED=n]`
  (`recheck/phoneHuntTwo.mjs`): the first light with the stick, start over by taps on the map's notes tab, reload, Outside
  tapped, layout checked, bell tolled with the use button and its pillars matched, then every light: walked up to with
  the stick (the script keeps the view on the light while the stick is held), Jump on the ice, the snowball button at
  the tree, the use button on the telescope and the sledge, standing still at the geyser. Getting to each light, the
  bell and the telescope is a teleport (the log says TELEPORT each time); so is the start of the sledge.
  On the final build (SwiftShader, 2 to 8 fps): `HUNT=2` with `SEED=429240`, `143080` and `224840` (every later spot,
  all twelve new ones included) each kept the layout through the reload, stood all twelve pillars over it, caught all
  twelve and reached "your 2nd hunt: found in 4 / 5 / 5 min" with the score on one line; every plain light was walked
  up to with W (on `143080` the first free start for the waterfall's light was up behind the fall, from where it is out
  of reach, and the next, from the west, walked up to it). `phoneworld.mjs` on a Pixel 7: the first hunt as before (all
  seven plain lights walked up to with the stick, nothing overlapping, closing card); `HUNT=2 SEED=531440` (all twelve
  new spots) to the closing card, every plain light walked up to with the stick after the teleport, the ice, tree,
  telescope, geyser and sledge won as above, nothing overlapping. `outside.mjs` plays the first hunt to its card as
  before (the new start over deals seed 172857). `leak.mjs`: textures 99 99 114 182 182 193 194 194 199 200 202 202,
  geometries flat at 306, no page errors. Pictures: scratch `game19/contact-third-spots.jpg` (the twelve new spots and
  the waterfall's before and after).
  Still rough: the new spots were judged by eye at 2 to 8 fps; the phone run teleports to every light; a sledge
  steered hard from the push still turns round and loses its light; the new spots are plain where they hide (no new
  props), and the lighthouse's sits against the tops of the boulders from some sides.
- **Before deploying**: nothing left to do by hand. Production still serves glb, mp3 and webp as immutable for a
  year under unhashed names, so every baked file the world fetches is now asked for as `name?v=<hash of its bytes>`
  (`src/utils/assetVersions.ts`; table written by `node scripts/asset-versions.mjs`, which `npm run build` runs first
  and every bake script runs last; `assetVersions.test.ts` fails when a file and the table disagree). A re-bake
  reaches returning visitors; an unchanged file stays cached. Since the fifteenth wave the room's own models
  (`/models/*.glb`), every texture (`/textures/*.webp`) and the room's record (`/audio/nordurljos.mp3`) are versioned
  the same way, and `bake-models.mjs` rewrites the table when it has finished.
- **What arrives when** (world README, "What is downloaded, and when"): the curtain waits only for code and scans.
  Models: the twelve seen from the cabin door together, then the rest four at a time, farthest last
  (`creatures/line.ts`, order = `CREATURES` in `creatures/models.ts`); recordings:
  wind, sea, gusts and steps at once, the others when the walker nears where they are heard (`world/earshot.ts`).
  Measured on the built site (wire bytes, world only): before the curtain can rise 1.68 MB had to be there (code and
  six scans), now 1.41 MB; after a minute at the cabin 8.45 MB had come, now 8.02 MB; after the farm and the pier
  8.45 MB, now 8.16 MB. `scan-bark.webp` is 512 px now (364 kB to 90 kB, same picture on the trunks).
- **Known rough edges**: horses' fore hooves still step about 29% short at the tolt (hind are close now); the cat's
  sit is only passable from the side and its walk and leap were never seen moving; ptarmigan wings are flat sheets;
  the flying owl keeps its cartoon eyes. dog.glb was 830 kB and is 449 kB: `slack` and `packing` in its recipe
  (`scripts/bake-tracks.mjs` drops the tracks of joints that never leave rest); everything else is under 420 kB.
  Models are 3.7 MB and recordings 1.1 MB in all.

## Never checked
- Nobody has listened to any sound or music, the new recordings included: they were picked by spectrum and their
  loudness matched to the old synthesis by measurement. Loop seams could click.
- The new animals were judged from still frames on a machine with no graphics card: motion, frame time and draw
  calls on a real GPU or a phone are unmeasured.
- Real phones, Safari and Firefox. Only Chrome on Linux, and an emulated Pixel 7.
- Game difficulty was tuned with bots. Trails, Rocks and Hopper may be too short.

## Open questions for Tómas
- Muncher and Blocks look a lot like Pac-Man and Tetris. Restyle, drop or keep?
- The world is now built and its shaders compiled behind the door while somebody walks indoors (`world/Backstage.tsx`,
  see the world's README). What is left at the door is the first picture (sending shapes and textures to the graphics
  card), which has only been timed on a machine without one. Time it on a real one with `recheck/door.mjs`.

## Commands
- `npx tsc --noEmit && npm run lint && npx vitest run && npm run build` (lint over `src scripts` has 73 warnings, 0 errors)
- `scripts/recheck/README.md`: scripts that walk through it all in a real browser and photograph it
- `node scripts/score/render.mjs [night]` renders the music (needs ffmpeg)

House rules that bite: files under 400 lines, functions under 60, no two files whose names differ only in case.
