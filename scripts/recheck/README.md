# Looking at the 3D room and world from a script

```bash
npm run build && npx serve out -l 3000     # /blob.html is the page
cd scripts/recheck && npm install
export URL=http://localhost:3000 P=/blob.html
```

Pictures land in `shots/`. Set `CHROME=/path/to/chrome` if Chrome is not installed the usual way.

| Script | What it does |
|---|---|
| `outside.mjs` | A whole visit: door, walk, jump, snowballs, map, sledge, 12 lights, storm, home |
| `phoneworld.mjs`, `phonegame.mjs` | Outside and the games on an emulated phone (`SLOW=4` for a slow one) |
| `film.mjs` | All 20 shots, and how far each is from the beat |
| `leave.mjs` | Every way back from walking; `unlock` is what Esc does in a real browser |
| `everything.mjs` | Touches every thing indoors, starts every game |
| `terminal.mjs`, `touch.mjs`, `sound.mjs` | Terminal, pointer and loudness |
| `world.mjs a here=x,z,yaw` | Photographs any spot outside |
| `piece.mjs File Component out.png "x,y,z>tx,ty,tz"` | One place from `world/places` by itself, with its cost |
| `game.mjs id out.png` | One game outside the room |
| `door.mjs`, `worldcost.mjs`, `ms.mjs`, `bytes.mjs` | Time through the door, milliseconds per frame, download size |
| `loudness.mjs [name ...]` | Each sound outdoors made from noise against its recording, in dB as an ear weighs them (needs no server) |
| `grid.mjs out.png cols width a.png b.png` | Contact sheet |
