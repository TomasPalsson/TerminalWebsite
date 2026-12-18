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
- **Known rough edges**: hooves slide about a quarter at full tolt; the flying owl is a different, whiter model than
  the sitting scan; the standing gull is a brown young bird with no feet; the stump's snow skirt looks like a fringe;
  the black sheep is nearly a silhouette in shadow; dog.glb is 830 kB (five clips), everything else under 420 kB.
  Models are 3.1 MB and recordings 1.1 MB in all.

## Never checked
- Nobody has listened to any sound or music, the new recordings included: they were picked by spectrum and their
  loudness matched to the old synthesis by measurement. Loop seams could click.
- The new animals were judged from still frames on a machine with no graphics card: motion, frame time and draw
  calls on a real GPU or a phone are unmeasured.
- Real phones, Safari and Firefox. Only Chrome on Linux, and an emulated Pixel 7.
- Game difficulty was tuned with bots. Trails, Rocks and Hopper may be too short.

## Open questions for Tómas
- Muncher and Blocks look a lot like Pac-Man and Tetris. Restyle, drop or keep?
- The door takes about 3 s to open, nearly all of it building shapes. Building them while walking indoors would hide it.

## Commands
- `npx tsc --noEmit && npm run lint && npx vitest run && npm run build` (1349 tests; lint has 74 warnings, 0 errors)
- `scripts/recheck/README.md`: scripts that walk through it all in a real browser and photograph it
- `node scripts/score/render.mjs [night]` renders the music (needs ffmpeg)

House rules that bite: files under 400 lines, functions under 60, no two files whose names differ only in case.
