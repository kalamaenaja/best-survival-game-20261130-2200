# best-survival-game-20261130-2200

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/kalamaenaja/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/kalamaenaja/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberfall — Survive the Hollow Vale. A complete original 2D top-down survival game: a hooded wanderer with a lantern gathers wood, stone, fiber and berries by day, builds campfires, torches, log walls and spike traps, cooks meals at a lit fire, and holds off wolves that hunt at night. Survive 5 nights to win. Vanilla JavaScript + canvas, no library, no network requests, synthesized WebAudio sound.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `game/index.html` from any static server. No build step.

## How to play

- **WASD / arrows** — move · **mouse** — aim · **click (or Space)** — chop, mine, pick & fight
- **B** — build menu · **1–4** — campfire / torch / log wall / spike trap, click the ground to place
- **Q** — eat (meals first, then berries) · **C** — cook a meal at a lit campfire (2 berries)
- **F** — stoke the campfire with wood · **P** — pause · **M** — mute · **Enter** — start / play again

Gather by day: pines and oaks give wood, boulders give stone, berry bushes give food, fiber grass gives fiber. At dusk the wolves come — a lit campfire holds them at bay, log walls slow them, spike traps bleed them. Hunger drains constantly; eat or starve. Survive all 5 nights and dawn on day 6 is yours.

## Layout

- `game/` — the playable game as static files (`index.html` + `src/`: config, random, world, input, audio, render, shots, main)
- `screenshots/` — 4 real renders of the game's own code (night, day, dusk, dawn)
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — a tiny static server for local play-testing

---

<sub>Entered on [make.fun](https://make.fun/?ref=kalamaenaja&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
