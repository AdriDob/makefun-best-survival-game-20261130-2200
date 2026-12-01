[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/AdriDob/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/AdriDob/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Emberwold — a tiny survival

An original top-down survival game for the make.fun **Best Survival Game** bounty. It runs in a
desktop browser from static files only — no build step, no network request, no libraries.

## Play

Serve `game/` with any static HTTP server and open `index.html` in desktop Chrome:

```sh
node serve.ts            # http://localhost:8080
```

Or simply open `game/index.html` through a local server of your choice.

### Controls

| Input | Action |
| --- | --- |
| WASD / arrows | Move |
| Mouse | Aim |
| Hold E | Gather wood, stone, berries |
| Space / left click | Swing (bare hands) |
| 1 / 2 / 3 | Select campfire / palisade wall / hands |
| Click / drag | Place the selected structure |
| R | Eat (steak, then berries) |
| C | Cook raw meat at a campfire |
| X | Craft the flint axe (3 wood, 2 stone) |
| P / Esc | Pause |

Survive the nights: wolves prowl the dark, fear the light of campfires, and will chew through
palisades. Eat before hunger drops you, and keep a fire lit when dusk comes.

## Repo layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to the output dir and writes
  `dossier.json` with the kit's `buildDossier`.
- `game/` — the whole game as static ES modules (`index.html` + `src/*.js`).
- `screenshots/` — real renders of the game taken with headless Chromium (`?shot=` scenes).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `serve.ts`, `shots.json` — local dev helpers.

## Screenshots

The game stages deterministic scenes behind `?shot=cover|gather|night|over|title&seed=N`
(see `game/src/shots.js`), which `shots.json` lists for the screenshot pass.
