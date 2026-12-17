# Games on the television

A game is one file here that exports a `GameDef` (see `game.ts`), plus one line in `index.ts`. The menu, the
pictures on the television, keyboard, mouse and touch controls, best scores and `play <id>` come with it.

1. Write `games/<id>.ts`. `snake.ts` is the one to copy.
2. Add it to `GAMES` in `index.ts`.
3. `npx vitest run src/components/terminal/games` — `games.test.ts` checks every file in this folder by itself.

Rules, all checked by that test:

- The picture is 320 × 240 units. `draw` paints all of it, every time, and changes nothing.
- `step` advances `TICK` (1/60 s). Keep time by adding up `TICK`; never read a clock.
- Randomness comes from `env.random`, sounds from `env.sfx`. The same seed must give the same game.
- It must be playable with the arrows and one button (`a`). The pointer is a bonus, except where `hint` says mouse.
- End by setting `over` to `'won'` or `'lost'`. The console shows the score, the best, and starts a fresh one.
- `score` is a whole number, bigger is better.

Use the colours and helpers in `draw.ts`, so every game looks made for the same machine.
