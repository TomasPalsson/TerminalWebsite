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
| Sound | a key of `SOUNDS` in `src/utils/roomFx.ts`, or `liveContext()`/`tone()` from `src/utils/audio.ts`. Check `sceneStore.getState().sound`. A real recording, when there is one: `playRecording(key, { gain, rate, pan, out })` from `src/utils/recordings.ts` answers false until its file has been fetched, so make the sound from noise then, as before (keys and sources: `scripts/sounds.mjs`; `scripts/recheck/loudness.mjs` weighs made against recorded) |

Budget for one place: 8 draw calls, 60k triangles, 1 ms a frame, no downloads. Nothing allocates every frame.
Snow lies on everything that faces up: `#dfe9f5`, roughness 0.85. Woods and stone are dark; it is the lamps and the sky
that give colour. Scale: eyes are 1.62 m above the ground.

## How it fits together

`terrain.ts` one height function that everything asks · `colliders.ts` solids, decks, the water's edge · `arena.ts` and
`stride.ts` walking · `sky.ts` the sky as a GLSL function, used by the dome and mirrored by the sea · `Atmosphere.tsx`
aurora, sea, snowfall, light · `place.ts` going through the door in the dark · `lamps.ts` lending lights out.
