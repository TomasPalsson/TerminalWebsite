# Looking at the 3D room and world from a script

```bash
npm run build && npx serve out -l 3000     # /blob.html is the page
cd scripts/recheck && npm install
export URL=http://localhost:3000 P=/blob.html
```

Pictures land in `shots/`. Set `CHROME=/path/to/chrome` if Chrome is not installed the usual way.

| Script | What it does |
|---|---|
| `outside.mjs` | A whole visit: door, walk, jump, snowballs, map, 12 lights (near misses with a snowball told to come closer), storm, closing card with the best time, start over, sledge, home (`WAIT=ms` a light on a slow machine). `HUNT=2 [SEED=n]`: start over, reload, then a whole second hunt in another layout read from `window.__hunt` (`huntTwo.mjs`) |
| `phoneworld.mjs`, `phonegame.mjs` | Outside and the games on an emulated phone (`SLOW=4` for a slow one); phoneworld plays the whole hunt with the thumbs (stick, look drag, Jump, snowball and use buttons; getting to each place and waiting out the geyser are teleports, and it says so), photographs the HUD at its busiest (hint, hot edge, use prompt, note, closing card, the map's two tabs) and lists anything on the screen lying on anything else (`DEVICE='iPhone SE landscape'`, `SHOTS=prefix`); also says whether the walking pill is up or faded, how far under the tabs the map's paper starts and how long each "noted:" line stayed on the screen. `HUNT=2 [SEED=n]`: the first light, start over from the map's notes tab, reload, then a whole second hunt in the layout read from `window.__hunt` (`phoneHuntTwo.mjs`) |
| `film.mjs` | All 20 shots, and how far each is from the beat |
| `leave.mjs` | Every way back from walking; `unlock` is what Esc does in a real browser |
| `everything.mjs` | Touches every thing indoors, starts every game |
| `terminal.mjs`, `touch.mjs`, `sound.mjs` | Terminal, pointer and loudness |
| `visit.mjs`, `leak.mjs` | Through the real door both ways, Escape; and what each trip outside leaves on the graphics card (`ORDER=a,b`, `REPEAT=2` for the long run, `TEXLOG=1` names every texture that stayed or went, with `texlog.mjs`) |
| `world.mjs a here=x,z,yaw` | Photographs any spot outside |
| `piece.mjs File Component out.png "x,y,z>tx,ty,tz"` | One place from `world/places` by itself, with its cost |
| `strip.mjs File Component out.png "x,y,z>tx,ty,tz" [key=value ...]` | One place by itself as a film strip: how its animals move (below) |
| `herd.mjs [quality ...]` | What the animals cost a frame from four spots, counted: draw calls, triangles, skinned meshes drawn, bones, mixers, shadow casters, script ms (`REPO=` another checkout, `DETAIL=1` triangles by place, `LIST=1` every mesh drawn by name, `SHOTS=prefix` a picture of each spot) |
| `pop.mjs out [quality ...]` | Whether anything jumps when the walker takes a step: each spot drawn, the walker moved `STEP` m on and back, drawn again; before, after and the difference side by side |
| `game.mjs id out.png` | One game outside the room |
| `door.mjs`, `worldcost.mjs`, `ms.mjs`, `bytes.mjs` | Time through the door, milliseconds per frame, download size |
| `arrivals.mjs` | Every model, texture and recording of one visit through the door with the second it came and where the walker was (desk, walking in, at the door, outdoors, back in); the room's own listed apart |
| `loudness.mjs [name ...]` | Each sound outdoors made from noise against its recording, in dB as an ear weighs them (needs no server) |
| `flare.mjs prefix` | The first light caught by the snowmen and its arrival in the sky, on the high tier with bloom pinned and the page's clock slowed (`SLOW=30`, `AT=5.3,6.1,...` seconds after the catch) |
| `huntsound.mjs [name ...]` | The light hunt's pings, catch chimes, ice and bell: WAVs in `shots/`, A-weighted level, peak and pitch over time (needs no server) |
| `grid.mjs out.png cols width a.png b.png` | Contact sheet |

## Motion without a GPU: `strip.mjs`

A software renderer draws about a frame a second, so nothing that moves can be judged by watching. `strip.mjs` mounts
one place as `piece.mjs` does, turns the frame loop off and steps time itself (`dt=` seconds a step; `useFrame` deltas,
`clock.elapsedTime` and `performance.now()` all follow, and `Math.random` is seeded), then draws every k-th step into
one contact sheet. The same command gives the same strip on any machine.

```bash
# The dog fetched at a walk: seen from 3 m off its left side, a frame every third of a second, paw heights to a .json
node strip.mjs Dog Dog /tmp/dog.png "3,0.6,0>0,0.3,0" follow='named(/^Sketchfab_Scene/)[0]' \
  walk='20,8>20,30>20,8@1.5' steps=300 every=10 cols=8 size=400,250 \
  each='named(/toes_jnt/).map(o => at(o)[1] - groundAt(at(o)[0], at(o)[2]))'
# The owl hooted at half a second in, followed from the side until it lands; and the same as a film
node strip.mjs Wood Wood /tmp/owl.png "3,0.4,-2.4>0,0.1,0" touch@0.5=owl from=1.7 steps=186 every=4 video=/tmp/owl.mp4 \
  follow='(() => { let m; s.scene.traverse(x => { if (x.isSkinnedMesh) m = x }); return at(m.parent) })()'
```

- `walk=x,z>x,z@speed` moves the walker the animals see (through as many points as given); the picture is taken from
  the view asked for, fixed, or with `follow=` relative to an object (turning with it) or to a point `[x, y, z]`.
- `touch=label` / `touch@2.5=label` touches a thing by its label, `run=` / `run@2.5=` runs a snippet in the page,
  `each=` runs one after every step and writes what it returns to `<out>.json`: a hoof's height above `groundAt`, or
  its place from step to step, which against the body's is how much a planted foot slides.
- `from=` skips the drawing (not the stepping) of the seconds before, `warm=` steps before time 0, `seed=` the dice.
- `with=File:Component,...` mounts other places alongside (the pier under the gulls, the farm round the cat);
  `fov=` narrows the lens to zoom in on a paw.
- `see=1` makes the walker the picture's own camera and the animals as thrifty as outside (posed only in sight, less
  often far off: `world/creatures/sight.ts`); without it every animal is posed on every step, whoever looks.
  `look=<js>` gives the point looked at, step by step, so the head can be turned away and back, and `follow=` with a
  point that moves walks the camera up to something; `quality=low` sets the tier.
- Snippets see `s` (the r3f state), `t`, `groundAt`, `handles`, `perform`, `store`, `named(/re/)` and `at(object)`.

