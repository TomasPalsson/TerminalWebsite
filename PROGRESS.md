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

## Was in the middle of: better-looking models
Tómas said any model may be fetched. Animals are the weakest part of the world.
1. **Whale**: "Game-ready Humpback Whale" by Allie2k, CC-BY, Sketchfab `da07e3ff73914ff28d2b8cf9da794036`, 5k triangles,
   no rig, head towards +z. Fits `places/whaleMaterial.ts`, which bends by position: scale to 13 m, add the `aFlip`
   attribute for the flippers and a colour attribute, use its texture. Looked good in its own preview.
2. **Horse**: "Rigged Mid Poly Horse" by antemeossa, CC-BY, `fea999c1d8d64eb4a9c2bb1fac1e7d83`, clips Stand, Walk,
   WalkToStop. Not yet judged up close against ours (`places/Horses.tsx`).
   Both download without a login from the Objaverse dataset on Hugging Face (`allenai/objaverse`, path in
   `object-paths.json.gz`). CC-BY needs a credit in `public/models/CREDITS.md` and on the page.
3. **Do not use** "Fox-rigged" (`b8a7c0e7…`): its material is named like a commercial game's asset, so the licence is
   doubtful. Check that on every Sketchfab model.
4. **Trees**: Poly Haven's firs are millions of triangles, but the twig textures of `fir_sapling` could replace the drawn
   needles in `places/woodSpray.ts`. `boulder_01`, `tree_stump_01/02` and `rock_07/09` are usable after simplifying.
5. No good free sheep found. Real recordings of steps, fire, wind and animals would help as much as models.

## Never checked
- Nobody has listened to any sound or music; balance was only measured.
- Real phones, Safari and Firefox. Only Chrome on Linux, and an emulated Pixel 7.
- Game difficulty was tuned with bots. Trails, Rocks and Hopper may be too short.

## Open questions for Tómas
- Muncher and Blocks look a lot like Pac-Man and Tetris. Restyle, drop or keep?
- The door takes about 3 s to open, nearly all of it building shapes. Building them while walking indoors would hide it.

## Commands
- `npx tsc --noEmit && npm run lint && npx vitest run && npm run build` (1229 tests; lint has 65 old warnings, 0 errors)
- `scripts/recheck/README.md`: scripts that walk through it all in a real browser and photograph it
- `node scripts/score/render.mjs [night]` renders the music (needs ffmpeg)

House rules that bite: files under 400 lines, functions under 60, no two files whose names differ only in case.
